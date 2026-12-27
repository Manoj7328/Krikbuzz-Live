import { Match } from '../models/Match.js';
import { Prediction, PREDICTION_STATUS, PREDICTION_TYPES } from '../models/Prediction.js';
import {
  getCyclePredictionMetadata,
  getLeaderboardData,
  getUserLeaderboardEntry,
  getValidOptions,
  isPredictionTypeLocked,
} from '../services/predictionService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const submitPrediction = asyncHandler(async (req, res) => {
  const matchId = (req.body.matchId || 'demo').trim();
  const predictionType = req.body.predictionType;
  const predictionValue = String(req.body.predictionValue || '').trim();

  if (!Object.values(PREDICTION_TYPES).includes(predictionType)) {
    throw new AppError('Invalid predictionType.', 400, 'INVALID_PREDICTION_TYPE');
  }

  const match = await Match.findOne({ matchId });
  if (!match) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  // Enforce cycle isolation: prediction must target the current active cycle
  if (req.body.cycleId && req.body.cycleId !== match.cycleId) {
    throw new AppError(
      `Predictions can only be submitted for the active cycle (${match.cycleId}).`,
      400,
      'INVALID_CYCLE'
    );
  }

  // Authoritative server-side lock check
  if (isPredictionTypeLocked(match, predictionType)) {
    throw new AppError(
      `Predictions for ${predictionType} are locked for cycle ${match.cycleId}.`,
      409,
      'PREDICTION_LOCKED'
    );
  }

  const validOptions = getValidOptions(match, predictionType);
  if (!validOptions.includes(predictionValue)) {
    throw new AppError(
      `Invalid predictionValue for ${predictionType}. Allowed values: ${validOptions.join(', ')}.`,
      400,
      'INVALID_PREDICTION_VALUE'
    );
  }

  // Always bind ownership to authenticated req.user._id (never trust client userId)
  const existing = await Prediction.findOne({
    userId: req.user._id,
    matchId: match.matchId,
    cycleId: match.cycleId,
    predictionType,
  });

  if (existing) {
    throw new AppError(
      `You have already submitted a ${predictionType} prediction for this cycle.`,
      409,
      'DUPLICATE_PREDICTION'
    );
  }

  try {
    const prediction = await Prediction.create({
      userId: req.user._id,
      matchId: match.matchId,
      cycleId: match.cycleId,
      predictionType,
      predictionValue,
      pointsAwarded: 0,
      status: PREDICTION_STATUS.OPEN,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        `You have already submitted a ${predictionType} prediction for this cycle.`,
        409,
        'DUPLICATE_PREDICTION'
      );
    }
    throw err;
  }
});

export const getMyPredictions = asyncHandler(async (req, res) => {
  const predictions = await Prediction.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const evaluated = predictions.filter((p) => p.status === PREDICTION_STATUS.EVALUATED);
  const correct = evaluated.filter((p) => p.isCorrect === true).length;
  const totalPoints = evaluated.reduce((sum, p) => sum + (p.pointsAwarded || 0), 0);

  res.status(200).json({
    predictions,
    summary: {
      total: predictions.length,
      evaluated: evaluated.length,
      correct,
      totalPoints,
      accuracy: evaluated.length > 0 ? Number(((correct / evaluated.length) * 100).toFixed(1)) : 0,
    },
  });
});

export const getMatchPredictions = asyncHandler(async (req, res) => {
  const match = await Match.findOne({ matchId: req.params.matchId });
  if (!match) {
    throw new AppError(`Match "${req.params.matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  const metadata = getCyclePredictionMetadata(match);
  const myPredictions = await Prediction.find({
    userId: req.user._id,
    matchId: match.matchId,
    cycleId: match.cycleId,
  }).lean();

  res.status(200).json({
    matchId: match.matchId,
    cycleId: match.cycleId,
    cycleNumber: match.cycleNumber,
    currentInnings: match.currentInnings,
    overs: match.overs,
    legalBalls: match.legalBalls,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    predictionTypes: metadata,
    myPredictions,
  });
});

export const getLeaderboard = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const leaderboard = await getLeaderboardData(limit);
  res.status(200).json({ leaderboard });
});

export const getMyLeaderboardRank = asyncHandler(async (req, res) => {
  const entry = await getUserLeaderboardEntry(req.user._id);
  res.status(200).json({ entry });
});
