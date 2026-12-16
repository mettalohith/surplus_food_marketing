import express from 'express';
import {
  joinWaitlist,
  getMyWaitlist,
  claimWaitlistOffer,
  leaveWaitlist,
} from '../controllers/waitlistController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect, authorize('customer'));

router.post('/', joinWaitlist);
router.get('/my-waitlist', getMyWaitlist);
router.post('/:id/claim', claimWaitlistOffer);
router.delete('/:id', leaveWaitlist);

export default router;
