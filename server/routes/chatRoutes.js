import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { body } from 'express-validator';
import { getChatHistory, postChatMessage } from '../controllers/chatController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const chatPostLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'You are sending messages too quickly. Please slow down.',
    },
  },
});

router.get('/:matchId', getChatHistory);

router.post(
  '/:matchId',
  chatPostLimiter,
  protect,
  [
    body('message')
      .trim()
      .notEmpty()
      .withMessage('Message cannot be empty.')
      .isLength({ min: 1, max: 300 })
      .withMessage('Message must be between 1 and 300 characters.'),
  ],
  validate,
  postChatMessage
);

export default router;
