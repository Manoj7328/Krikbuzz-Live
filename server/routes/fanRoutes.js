import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { ROLES } from '../utils/roles.js';

const router = Router();

router.get('/status', protect, authorize(ROLES.FAN, ROLES.ADMIN), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Fan access granted.',
    user: {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

export default router;
