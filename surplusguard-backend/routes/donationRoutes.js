import express from 'express';
import {
  createDonationRequest,
  getMyDonationRequests,
  getRestaurantDonationRequests,
  getDonationById,
  acceptDonation,
  rejectDonation,
  markDonationReady,
  verifyDonationPickup,
  cancelDonation,
  updateDonationTracking,
} from '../controllers/donationController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize, requireVerifiedAccount } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  createDonationValidator,
  rejectOrCancelDonationValidator,
  verifyDonationPickupValidator,
} from '../validators/donationValidator.js';

const router = express.Router();

router.use(protect);

router.post(
  '/request',
  authorize('ngo'),
  requireVerifiedAccount,
  createDonationValidator,
  validateRequest,
  createDonationRequest
);
router.get('/my-requests', authorize('ngo'), getMyDonationRequests);
router.get('/restaurant-requests', authorize('restaurant'), getRestaurantDonationRequests);
router.get('/:id', getDonationById);

router.patch('/:id/accept', authorize('restaurant'), acceptDonation);
router.patch(
  '/:id/reject',
  authorize('restaurant'),
  rejectOrCancelDonationValidator,
  validateRequest,
  rejectDonation
);
router.patch('/:id/ready', authorize('restaurant'), markDonationReady);
router.patch(
  '/:id/verify-pickup',
  authorize('restaurant'),
  verifyDonationPickupValidator,
  validateRequest,
  verifyDonationPickup
);
router.patch(
  '/:id/cancel',
  authorize('ngo'),
  rejectOrCancelDonationValidator,
  validateRequest,
  cancelDonation
);
router.patch('/:id/tracking', authorize('ngo'), updateDonationTracking);

export default router;
