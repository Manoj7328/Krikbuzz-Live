import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get(
  '/status',
  protect,
  authorize(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const [totalUsers, adminCount, fanCount] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: ROLES.ADMIN }),
      User.countDocuments({ role: ROLES.FAN }),
    ]);

    res.status(200).json({
      success: true,
      message: 'Admin access granted.',
      admin: {
        _id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
      },
      stats: {
        totalUsers,
        adminCount,
        fanCount,
      },
    });
  })
);

export default router;
