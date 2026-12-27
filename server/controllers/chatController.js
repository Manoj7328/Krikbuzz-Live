import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { moderateChatMessage } from '../services/chatModerationService.js';
import { wsHub } from '../websocket/wsHub.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getChatHistory = asyncHandler(async (req, res) => {
  const matchId = req.params.matchId || 'demo';
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

  const messages = await ChatMessage.find({
    matchId,
    moderationStatus: 'APPROVED',
    isDeleted: false,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  messages.reverse();

  res.status(200).json({ messages });
});

export const postChatMessage = asyncHandler(async (req, res) => {
  const matchId = req.params.matchId || 'demo';
  const text = String(req.body.message || '').trim();

  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404, 'MATCH_NOT_FOUND');
  }

  // Server-side moderation before broadcasting
  const moderation = await moderateChatMessage(text);

  const saved = await ChatMessage.create({
    matchId,
    userId: req.user._id,
    userName: req.user.name,
    userRole: req.user.role,
    message: text,
    moderationStatus: moderation.allowed ? 'APPROVED' : 'REJECTED',
    moderationReason: moderation.reason,
    moderationSource: moderation.source,
  });

  if (!moderation.allowed) {
    return res.status(422).json({
      success: false,
      error: {
        code: 'MESSAGE_REJECTED',
        message: moderation.reason || 'Message blocked by moderation.',
        source: moderation.source,
      },
    });
  }

  // Broadcast ONLY approved messages over the existing WebSocket hub
  wsHub.publishChatMessage(saved);

  return res.status(201).json({
    message: {
      _id: saved._id,
      matchId: saved.matchId,
      userId: saved.userId,
      userName: saved.userName,
      userRole: saved.userRole,
      message: saved.message,
      moderationStatus: saved.moderationStatus,
      moderationSource: saved.moderationSource,
      createdAt: saved.createdAt,
    },
  });
});
