import { Router } from 'express';
import { body } from 'express-validator';
import {
  getLeaderboard,
  getMatchPredictions,
  getMyLeaderboardRank,
  getMyPredictions,
  submitPrediction,
} from '../controllers/predictionController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Public leaderboard
router.get('/leaderboard', getLeaderboard);

// Authenticated prediction routes
router.get('/leaderboard/me', protect, getMyLeaderboardRank);
router.get('/my', protect, getMyPredictions);
router.get('/match/:matchId', protect, getMatchPredictions);

router.post(
  '/',
  protect,
  [
    body('matchId').optional().trim().notEmpty().withMessage('matchId cannot be empty.'),
    body('predictionType').trim().notEmpty().withMessage('predictionType is required.'),
    body('predictionValue').trim().notEmpty().withMessage('predictionValue is required.'),
  ],
  validate,
  submitPrediction
);

export default router;
