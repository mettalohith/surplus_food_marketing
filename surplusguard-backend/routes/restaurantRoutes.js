import express from 'express';
import {
  getRestaurants,
  getRestaurantById,
  getRestaurantDashboard,
  updateRestaurantProfile,
  getRestaurantListings,
} from '../controllers/restaurantController.js';
import { getRestaurantReviews } from '../controllers/reviewController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';

const router = express.Router();

router.get('/', getRestaurants);
router.get('/dashboard', protect, authorize('restaurant'), getRestaurantDashboard);
router.put(
  '/profile',
  protect,
  authorize('restaurant'),
  uploadSingleImage('profileImage'),
  updateRestaurantProfile
);
router.get('/my-listings', protect, authorize('restaurant'), getRestaurantListings);
router.get('/:id/reviews', getRestaurantReviews);
router.get('/:id', getRestaurantById);

export default router;
