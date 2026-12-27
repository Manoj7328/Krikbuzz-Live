import { Prediction, PREDICTION_STATUS, PREDICTION_TYPES } from '../models/Prediction.js';
import { User } from '../models/User.js';

export const TOTAL_RUNS_RANGES = Object.freeze(['0-119', '120-159', '160-199', '200+']);
export const TOTAL_WICKETS_RANGES = Object.freeze(['0-3', '4-6', '7-10']);

export const PREDICTION_RULES = Object.freeze({
  [PREDICTION_TYPES.MATCH_WINNER]: {
    label: 'Match Winner',
    description: 'Predict which team wins the match.',
    lockRule: 'Locks when the 2nd innings begins.',
    points: 20,
  },
  [PREDICTION_TYPES.FIRST_INNINGS_WINNER]: {
    label: 'Higher Innings Total',
    description: 'Predict which team finishes with the higher innings score.',
    lockRule: 'Locks after 10.0 overs (60 legal balls) of the 1st innings.',
    points: 15,
  },
  [PREDICTION_TYPES.TOTAL_RUNS_RANGE]: {
    label: '1st Innings Runs Range',
    description: 'Predict the total runs scored in the 1st innings.',
    lockRule: 'Locks after 5.0 overs (30 legal balls) of the 1st innings.',
    points: 15,
  },
  [PREDICTION_TYPES.TOTAL_WICKETS_RANGE]: {
    label: '1st Innings Wickets Range',
    description: 'Predict total wickets lost in the 1st innings.',
    lockRule: 'Locks after 5.0 overs (30 legal balls) of the 1st innings.',
    points: 10,
  },
});

export function getRunsRange(runs) {
  if (runs < 120) return '0-119';
  if (runs < 160) return '120-159';
  if (runs < 200) return '160-199';
  return '200+';
}

export function getWicketsRange(wickets) {
  if (wickets <= 3) return '0-3';
  if (wickets <= 6) return '4-6';
  return '7-10';
}

export function getValidOptions(match, predictionType) {
  const teamA = match.teams.teamA.name;
  const teamB = match.teams.teamB.name;

  switch (predictionType) {
    case PREDICTION_TYPES.MATCH_WINNER:
    case PREDICTION_TYPES.FIRST_INNINGS_WINNER:
      return [teamA, teamB];
    case PREDICTION_TYPES.TOTAL_RUNS_RANGE:
      return [...TOTAL_RUNS_RANGES];
    case PREDICTION_TYPES.TOTAL_WICKETS_RANGE:
      return [...TOTAL_WICKETS_RANGES];
    default:
      return [];
  }
}

/**
 * Authoritative server-side locking check based strictly on persisted match state.
 */
export function isPredictionTypeLocked(match, predictionType) {
  const innings = match.currentInnings;
  const legalBalls = match.legalBalls;

  switch (predictionType) {
    case PREDICTION_TYPES.MATCH_WINNER:
      return innings >= 2;
    case PREDICTION_TYPES.FIRST_INNINGS_WINNER:
      return innings >= 2 || legalBalls >= 60;
    case PREDICTION_TYPES.TOTAL_RUNS_RANGE:
    case PREDICTION_TYPES.TOTAL_WICKETS_RANGE:
      return innings >= 2 || legalBalls >= 30;
    default:
      return true;
  }
}

export function getCyclePredictionMetadata(match) {
  return Object.values(PREDICTION_TYPES).map((type) => ({
    predictionType: type,
    ...PREDICTION_RULES[type],
    options: getValidOptions(match, type),
    locked: isPredictionTypeLocked(match, type),
  }));
}

/**
 * Marks any OPEN predictions whose server-side lock threshold has been crossed as LOCKED.
 */
export async function lockDuePredictions(match) {
  const now = new Date();
  const typesToLock = Object.values(PREDICTION_TYPES).filter((type) =>
    isPredictionTypeLocked(match, type)
  );

  if (typesToLock.length === 0) return 0;

  const result = await Prediction.updateMany(
    {
      matchId: match.matchId,
      cycleId: match.cycleId,
      predictionType: { $in: typesToLock },
      status: PREDICTION_STATUS.OPEN,
    },
    {
      $set: {
        status: PREDICTION_STATUS.LOCKED,
        lockedAt: now,
      },
    }
  );

  return result.modifiedCount || 0;
}

/**
 * Evaluates a single prediction type against completed persisted outcomes.
 * Returns { actualResult, isCorrect, pointsAwarded }.
 */
export function scorePredictionValue(predictionType, predictionValue, outcomeMap) {
  const actualResult = outcomeMap[predictionType];
  if (actualResult === undefined || actualResult === null) {
    return null;
  }

  const rule = PREDICTION_RULES[predictionType];
  const isCorrect = actualResult === predictionValue;
  return {
    actualResult,
    isCorrect,
    pointsAwarded: isCorrect ? rule.points : 0,
  };
}

/**
 * Atomically evaluates all un-evaluated predictions for a specific (matchId, cycleId).
 * Safe against duplicate execution: each prediction transitions to EVALUATED at most once.
 */
export async function evaluatePredictionsForCycle(matchId, cycleId, outcomeMap) {
  const pending = await Prediction.find({
    matchId,
    cycleId,
    predictionType: { $in: Object.keys(outcomeMap) },
    status: { $ne: PREDICTION_STATUS.EVALUATED },
  }).lean();

  if (pending.length === 0) return 0;

  const now = new Date();
  let evaluatedCount = 0;

  for (const pred of pending) {
    const scored = scorePredictionValue(pred.predictionType, pred.predictionValue, outcomeMap);
    if (!scored) continue;

    // Atomic transition guard prevents double-awarding points
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: { $ne: PREDICTION_STATUS.EVALUATED } },
      {
        $set: {
          status: PREDICTION_STATUS.EVALUATED,
          isCorrect: scored.isCorrect,
          pointsAwarded: scored.pointsAwarded,
          actualResult: scored.actualResult,
          evaluatedAt: now,
        },
      },
      { new: true }
    );

    if (!updated) continue;

    evaluatedCount += 1;

    await User.findByIdAndUpdate(pred.userId, {
      $inc: {
        totalPoints: scored.pointsAwarded,
        predictionsCount: 1,
        exactHits: scored.isCorrect ? 1 : 0,
      },
    });
  }

  return evaluatedCount;
}

/**
 * Computes persistent leaderboard strictly from EVALUATED predictions via MongoDB aggregation.
 * Deterministic tie-breaking:
 *   1. totalPoints DESC
 *   2. correctPredictions DESC
 *   3. accuracy DESC
 *   4. username ASC
 *   5. userId ASC
 */
export async function getLeaderboardData(limit = 50) {
  const rows = await Prediction.aggregate([
    { $match: { status: PREDICTION_STATUS.EVALUATED } },
    {
      $group: {
        _id: '$userId',
        totalPoints: { $sum: '$pointsAwarded' },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$isCorrect', true] }, 1, 0] },
        },
        totalEvaluated: { $sum: 1 },
      },
    },
    {
      $addFields: {
        accuracy: {
          $cond: [
            { $gt: ['$totalEvaluated', 0] },
            { $round: [{ $multiply: [{ $divide: ['$correctPredictions', '$totalEvaluated'] }, 100] }, 1] },
            0,
          ],
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $project: {
        _id: 0,
        userId: '$_id',
        username: '$user.name',
        totalPoints: 1,
        correctPredictions: 1,
        totalEvaluated: 1,
        accuracy: 1,
      },
    },
    {
      $sort: {
        totalPoints: -1,
        correctPredictions: -1,
        accuracy: -1,
        username: 1,
        userId: 1,
      },
    },
    { $limit: Math.min(Math.max(Number(limit) || 50, 1), 200) },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));
}

export async function getUserLeaderboardEntry(userId) {
  const allRows = await getLeaderboardData(200);
  const found = allRows.find((r) => r.userId.toString() === userId.toString());
  if (found) return found;

  const user = await User.findById(userId).select('name').lean();
  return {
    rank: null,
    userId,
    username: user?.name || 'User',
    totalPoints: 0,
    correctPredictions: 0,
    totalEvaluated: 0,
    accuracy: 0,
  };
}
