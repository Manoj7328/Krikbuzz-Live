import { Ball } from '../models/Ball.js';
import { calculateRunRate, formatOvers } from './cricketScoringService.js';

export async function buildScoreboard(match) {
  const lastSixDeliveries = await Ball.find({
    matchId: match.matchId,
    cycleId: match.cycleId,
    innings: match.currentInnings,
  })
    .sort({ seq: -1 })
    .limit(6)
    .lean();

  lastSixDeliveries.reverse();

  const overs = formatOvers(match.legalBalls);
  const runRate = calculateRunRate(match.score, match.legalBalls);

  return {
    matchId: match.matchId,
    title: match.title,
    matchType: match.matchType,
    oversPerInnings: match.oversPerInnings,
    status: match.status,
    cycleId: match.cycleId,
    cycleNumber: match.cycleNumber,
    currentInnings: match.currentInnings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    totalRuns: match.score,
    totalWickets: match.wickets,
    overs,
    legalBalls: match.legalBalls,
    runRate,
    striker: match.striker,
    nonStriker: match.nonStriker,
    bowler: match.bowler,
    lastSixDeliveries,
    previousInningsScore: match.previousInningsScore || null,
    targetScore: match.targetScore ?? null,
    lastSeq: match.lastSeq,
    lastResult: match.lastResult || null,
    teams: {
      teamA: {
        id: match.teams.teamA.id,
        name: match.teams.teamA.name,
        shortName: match.teams.teamA.shortName,
      },
      teamB: {
        id: match.teams.teamB.id,
        name: match.teams.teamB.name,
        shortName: match.teams.teamB.shortName,
      },
    },
    updatedAt: match.updatedAt,
  };
}
