import express from 'express';
import {
  confirmPayAtPickup,
  getMyPayments,
  getPaymentByOrder,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/my-payments', authorize('customer'), getMyPayments);
router.patch('/:orderId/confirm-pickup', authorize('restaurant', 'admin'), confirmPayAtPickup);
router.patch('/:orderId/confirm', authorize('restaurant', 'admin'), confirmPayAtPickup);
router.get('/:orderId', getPaymentByOrder);
router.get('/:orderId/status', getPaymentByOrder);

export default router;
