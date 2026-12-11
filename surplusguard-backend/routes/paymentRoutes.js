import express from 'express';
import {
  createPaymentOrder,
  verifyPayment,
  getPaymentByOrder,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/create-order', authorize('customer'), createPaymentOrder);
router.post('/verify', authorize('customer'), verifyPayment);
router.get('/:orderId', getPaymentByOrder);

export default router;
