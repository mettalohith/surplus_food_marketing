import express from 'express';
import {
  createPickupSlot,
  getRestaurantPickupSlots,
  getMyPickupSlots,
  updatePickupSlot,
  deletePickupSlot,
} from '../controllers/pickupSlotController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize, requireVerifiedAccount } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.get('/restaurant/:restaurantId', getRestaurantPickupSlots);
router.get('/my-slots', protect, authorize('restaurant'), getMyPickupSlots);
router.post('/', protect, authorize('restaurant'), requireVerifiedAccount, createPickupSlot);
router.patch('/:id', protect, authorize('restaurant'), updatePickupSlot);
router.delete('/:id', protect, authorize('restaurant'), deletePickupSlot);

export default router;
