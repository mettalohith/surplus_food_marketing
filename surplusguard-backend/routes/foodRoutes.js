import express from 'express';
import {
  createFoodListing,
  getFoodListings,
  getFoodListingById,
  updateFoodListing,
  deleteFoodListing,
  getNearbyFood,
  getDiscountedFood,
  getDonationFood,
  getMyFoodListings,
  togglePauseFoodListing,
  getPublicImpact,
} from '../controllers/foodController.js';
import { protect, optionalAuth } from '../middleware/authMiddleware.js';
import { authorize, requireVerifiedAccount } from '../middleware/roleMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { createFoodValidator, updateFoodValidator } from '../validators/foodValidator.js';

const router = express.Router();

router.get('/public-impact', getPublicImpact);
router.get('/nearby', optionalAuth, getNearbyFood);
router.get('/discounted', optionalAuth, getDiscountedFood);
router.get('/donations', optionalAuth, getDonationFood);
router.get('/my-listings', protect, authorize('restaurant'), getMyFoodListings);

router.post(
  '/',
  protect,
  authorize('restaurant'),
  requireVerifiedAccount,
  uploadSingleImage('foodImage'),
  createFoodValidator,
  validateRequest,
  createFoodListing
);
router.get('/', optionalAuth, getFoodListings);
router.get('/:id', optionalAuth, getFoodListingById);
router.put(
  '/:id',
  protect,
  authorize('restaurant'),
  requireVerifiedAccount,
  uploadSingleImage('foodImage'),
  updateFoodValidator,
  validateRequest,
  updateFoodListing
);
router.patch(
  '/:id/pause',
  protect,
  authorize('restaurant'),
  requireVerifiedAccount,
  togglePauseFoodListing
);
router.delete('/:id', protect, authorize('restaurant'), deleteFoodListing);

export default router;
