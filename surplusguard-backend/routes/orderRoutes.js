import express from 'express';
import {
  createOrder,
  getMyOrders,
  getOrderById,
  getRestaurantOrders,
  acceptOrder,
  rejectOrder,
  markOrderReady,
  verifyOrderPickup,
  cancelOrder,
  getOrderPickupPass,
  confirmOrderPayment,
} from '../controllers/orderController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  createOrderValidator,
  rejectOrCancelOrderValidator,
  verifyPickupValidator,
} from '../validators/orderValidator.js';

const router = express.Router();

router.use(protect);

router.post('/', authorize('customer'), createOrderValidator, validateRequest, createOrder);
router.get('/my-orders', authorize('customer'), getMyOrders);
router.get('/restaurant-orders', authorize('restaurant'), getRestaurantOrders);
router.get('/:id/pickup-pass', authorize('customer'), getOrderPickupPass);
router.get('/:id', getOrderById);

router.patch('/:id/accept', authorize('restaurant'), acceptOrder);
router.patch(
  '/:id/reject',
  authorize('restaurant'),
  rejectOrCancelOrderValidator,
  validateRequest,
  rejectOrder
);
router.patch('/:id/ready', authorize('restaurant'), markOrderReady);
router.patch(
  '/:id/verify-pickup',
  authorize('restaurant'),
  verifyPickupValidator,
  validateRequest,
  verifyOrderPickup
);
router.patch('/:id/confirm-payment', authorize('restaurant', 'admin'), confirmOrderPayment);
router.patch(
  '/:id/cancel',
  authorize('customer'),
  rejectOrCancelOrderValidator,
  validateRequest,
  cancelOrder
);

export default router;
