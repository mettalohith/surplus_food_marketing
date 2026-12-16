import express from 'express';
import {
  createGroupOrder,
  getGroupOrderByCode,
  getMyGroupOrders,
  getRestaurantGroupOrders,
  joinGroupOrder,
  leaveGroupOrder,
  updateGroupOrderStatus,
} from '../controllers/groupOrderController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/', authorize('customer'), createGroupOrder);
router.get('/my-groups', authorize('customer'), getMyGroupOrders);
router.get('/restaurant', authorize('restaurant'), getRestaurantGroupOrders);
router.get('/code/:groupCode', getGroupOrderByCode);
router.post('/:groupCode/join', authorize('customer'), joinGroupOrder);
router.patch('/:id/leave', authorize('customer'), leaveGroupOrder);
router.patch('/:id/status', authorize('restaurant'), updateGroupOrderStatus);

export default router;
