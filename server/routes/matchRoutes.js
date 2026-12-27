import { Router } from 'express';
import {
  getMatchBalls,
  getMatchById,
  listMatches,
  simulateBall,
} from '../controllers/matchController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { ROLES } from '../utils/roles.js';

const router = Router();

router.get('/', listMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getMatchBalls);

// ADMIN-only manual single-ball simulation trigger
router.post('/:id/simulate', protect, authorize(ROLES.ADMIN), simulateBall);

export default router;
