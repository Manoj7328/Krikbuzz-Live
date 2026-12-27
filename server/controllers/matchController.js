import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { buildScoreboard } from '../services/scoreboardService.js';
import { matchSimulator } from '../simulator/matchSimulator.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMatches = asyncHandler(async (_req, res) => {
  const matches = await Match.find().sort({ updatedAt: -1 });
  const scoreboards = await Promise.all(matches.map((m) => buildScoreboard(m)));
  res.status(200).json({ matches: scoreboards });
});

export const getMatchById = asyncHandler(async (req, res) => {
  const match = await Match.findOne({ matchId: req.params.id });
  if (!match) {
    throw new AppError(`Match "${req.params.id}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  const scoreboard = await buildScoreboard(match);
  res.status(200).json(scoreboard);
});

export const getMatchBalls = asyncHandler(async (req, res) => {
  const matchId = req.params.id;
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  const rawSince = req.query.since;
  const since = rawSince !== undefined ? Number(rawSince) : 0;
  if (!Number.isFinite(since) || since < 0) {
    throw new AppError('Query parameter "since" must be a non-negative integer.', 400, 'INVALID_SINCE');
  }

  const rawLimit = req.query.limit;
  const limit = rawLimit !== undefined ? Math.min(Math.max(Number(rawLimit) || 50, 1), 200) : null;

  const query = Ball.find({
    matchId,
    seq: { $gt: Math.floor(since) },
  }).sort({ seq: 1 });

  if (limit !== null) {
    query.limit(limit);
  }

  const balls = await query.lean();

  res.status(200).json({ balls });
});

export const simulateBall = asyncHandler(async (req, res) => {
  const matchId = req.params.id;
  const result = await matchSimulator.deliverNextBall(matchId);

  if (!result) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  res.status(201).json({
    ball: result.ball,
    match: result.match,
    events: result.events,
  });
});
