import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { getActivityTimeline } from '../services/activityService.js';

const router = express.Router();

router.use(protect);
router.get('/', getActivityTimeline);

export default router;
