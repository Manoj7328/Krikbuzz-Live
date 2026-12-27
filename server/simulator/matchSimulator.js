import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import {
  applyDelivery,
  createInitialCycleState,
  determineMatchResult,
  startSecondInnings,
} from '../services/cricketScoringService.js';
import { ensureSeqFloor, getNextSeq } from '../services/sequenceService.js';
import { buildScoreboard } from '../services/scoreboardService.js';
import { DEMO_TEAMS } from './demoTeams.js';
import { generateRandomDelivery } from './ballGenerator.js';
import { wsHub } from '../websocket/wsHub.js';
import {
  evaluatePredictionsForCycle,
  getRunsRange,
  getWicketsRange,
  lockDuePredictions,
} from '../services/predictionService.js';
import { PREDICTION_TYPES } from '../models/Prediction.js';
import { generateBallCommentary } from '../services/aiService.js';

export const DEMO_MATCH_ID = 'demo';

class MatchSimulator {
  constructor() {
    this.running = false;
    this.timer = null;
    this.intervalMs = 3000;
    // Serialized promise chain prevents concurrent deliveries from corrupting match state
    this.queue = Promise.resolve();
  }

  enqueue(task) {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  /**
   * Idempotently ensures the permanent "demo" match exists in MongoDB
   * and synchronizes the atomic sequence counter floor.
   */
  async initializeDemoMatch() {
    let match = await Match.findOne({ matchId: DEMO_MATCH_ID });

    if (!match) {
      const initialState = createInitialCycleState(DEMO_TEAMS, 1, DEMO_MATCH_ID, 20);
      try {
        match = await Match.create(initialState);
        console.log(`Initialized demo match "${DEMO_MATCH_ID}" (cycleId: ${match.cycleId})`);
      } catch (err) {
        if (err.code === 11000) {
          match = await Match.findOne({ matchId: DEMO_MATCH_ID });
        } else {
          throw err;
        }
      }
    }

    const floor = await ensureSeqFloor(DEMO_MATCH_ID);
    if (floor > match.lastSeq) {
      match.lastSeq = floor;
      await match.save();
    }

    return match;
  }

  /**
   * Generates, scores, and persists exactly one delivery atomically.
   * Handles innings transitions (1 -> 2) and continuous cycle rollover.
   */
  deliverNextBall(matchId = DEMO_MATCH_ID, forcedDelivery = null) {
    return this.enqueue(async () => {
      const match = await Match.findOne({ matchId });
      if (!match) {
        return null;
      }

      const plainState = match.toObject();
      const delivery = forcedDelivery || generateRandomDelivery();
      const { nextState, ballData, events } = applyDelivery(plainState, delivery);

      const seq = await getNextSeq(matchId);

      const ballDoc = await Ball.create({
        matchId,
        cycleId: plainState.cycleId,
        innings: plainState.currentInnings,
        seq,
        ...ballData,
        commentary: null,
        timestamp: new Date(),
      });

      let stateToPersist = nextState;
      let lastResult = plainState.lastResult;

      if (events.matchComplete) {
        const result = determineMatchResult(nextState);
        lastResult = {
          winner: result.winner,
          summary: result.summary,
          completedCycleId: plainState.cycleId,
          completedAt: new Date(),
        };
        const nextCycleNumber = plainState.cycleNumber + 1;
        stateToPersist = createInitialCycleState(
          plainState.teams,
          nextCycleNumber,
          matchId,
          plainState.oversPerInnings
        );
      } else if (events.inningsComplete && plainState.currentInnings === 1) {
        stateToPersist = startSecondInnings(nextState, plainState.teams);
      }

      const updatedMatch = await Match.findOneAndUpdate(
        { matchId },
        {
          $set: {
            cycleId: stateToPersist.cycleId,
            cycleNumber: stateToPersist.cycleNumber,
            currentInnings: stateToPersist.currentInnings,
            battingTeam: stateToPersist.battingTeam,
            bowlingTeam: stateToPersist.bowlingTeam,
            score: stateToPersist.score,
            wickets: stateToPersist.wickets,
            legalBalls: stateToPersist.legalBalls,
            overs: stateToPersist.overs,
            runRate: stateToPersist.runRate,
            striker: stateToPersist.striker,
            nonStriker: stateToPersist.nonStriker,
            bowler: stateToPersist.bowler,
            nextBatterIndex: stateToPersist.nextBatterIndex,
            currentOver: stateToPersist.currentOver,
            ballInOver: stateToPersist.ballInOver,
            previousInningsScore: stateToPersist.previousInningsScore,
            targetScore: stateToPersist.targetScore,
            lastSeq: seq,
            lastResult,
          },
        },
        { new: true }
      );

      const ballObject = ballDoc.toObject();

      // Broadcast ONLY after successful MongoDB persistence (Ball + Match updated)
      wsHub.publishBall(ballObject);

      // Server-side prediction locking and cycle-scoped evaluation (non-fatal on error)
      try {
        await lockDuePredictions(updatedMatch);

        if (events.inningsComplete && plainState.currentInnings === 1) {
          await evaluatePredictionsForCycle(matchId, plainState.cycleId, {
            [PREDICTION_TYPES.TOTAL_RUNS_RANGE]: getRunsRange(nextState.score),
            [PREDICTION_TYPES.TOTAL_WICKETS_RANGE]: getWicketsRange(nextState.wickets),
          });
        }

        if (events.matchComplete) {
          const result = determineMatchResult(nextState);
          const firstRuns = plainState.previousInningsScore?.runs ?? 0;
          const higherInningsTeam =
            firstRuns > nextState.score
              ? plainState.previousInningsScore?.team
              : nextState.score > firstRuns
                ? nextState.battingTeam
                : 'TIE';

          await evaluatePredictionsForCycle(matchId, plainState.cycleId, {
            [PREDICTION_TYPES.MATCH_WINNER]: result.winner || 'TIE',
            [PREDICTION_TYPES.FIRST_INNINGS_WINNER]: higherInningsTeam,
          });
        }
      } catch (err) {
        console.error('Prediction lock/evaluation error:', err.message);
      }

      const scoreboard = await buildScoreboard(updatedMatch);

      // Fire-and-forget async AI commentary: NEVER blocks ball simulation or WS broadcast
      setImmediate(() => {
        generateBallCommentary(ballObject, scoreboard).catch((err) => {
          console.error('Async AI commentary error:', err.message);
        });
      });

      return {
        ball: ballObject,
        match: scoreboard,
        events,
      };
    });
  }

  scheduleNextTick() {
    if (!this.running) return;

    this.timer = setTimeout(async () => {
      try {
        await this.deliverNextBall(DEMO_MATCH_ID);
      } catch (err) {
        console.error('Simulator tick error:', err.message);
      } finally {
        this.scheduleNextTick();
      }
    }, this.intervalMs);
  }

  /**
   * Starts the singleton continuous simulator loop (<= 3000ms interval).
   */
  async start(intervalMs = 3000) {
    if (this.running) {
      return;
    }

    this.intervalMs = Math.min(Math.max(Number(intervalMs) || 3000, 500), 3000);
    await this.initializeDemoMatch();

    this.running = true;
    console.log(`Match simulator started for "${DEMO_MATCH_ID}" (interval: ${this.intervalMs}ms)`);
    this.scheduleNextTick();
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    console.log('Match simulator stopped');
  }

  isRunning() {
    return this.running;
  }
}

// Singleton instance — prevents duplicate simulator loops inside the process
export const matchSimulator = new MatchSimulator();
