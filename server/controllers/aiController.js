import { askMatchQuestion, getMatchInsights } from '../services/aiService.js';
import { getGeminiModel, isGeminiConfigured } from '../services/geminiClient.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAiStatus = asyncHandler(async (_req, res) => {
  res.status(200).json({
    configured: isGeminiConfigured(),
    model: getGeminiModel(),
  });
});

export const getInsights = asyncHandler(async (req, res) => {
  const matchId = req.params.matchId || 'demo';
  const insights = await getMatchInsights(matchId);
  if (!insights) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }
  res.status(200).json(insights);
});

export const askAi = asyncHandler(async (req, res) => {
  const matchId = (req.body.matchId || 'demo').trim();
  const question = String(req.body.question || '').trim();

  const result = await askMatchQuestion({ matchId, question });
  if (!result.found) {
    throw new AppError(result.answer, 404, 'MATCH_NOT_FOUND');
  }

  res.status(200).json(result);
});
