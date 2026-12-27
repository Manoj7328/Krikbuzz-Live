import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { body } from 'express-validator';
import { askAi, getAiStatus, getInsights } from '../controllers/aiController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const aiAskLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many AI questions. Please wait a minute and try again.',
    },
  },
});

router.get('/status', getAiStatus);
router.get('/insights/:matchId', getInsights);

router.post(
  '/ask',
  aiAskLimiter,
  protect,
  [
    body('matchId').optional().trim().notEmpty().withMessage('matchId cannot be empty.'),
    body('question')
      .trim()
      .notEmpty()
      .withMessage('Question is required.')
      .isLength({ min: 2, max: 300 })
      .withMessage('Question must be between 2 and 300 characters.'),
  ],
  validate,
  askAi
);

export default router;
