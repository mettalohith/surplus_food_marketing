import express from 'express';
import {
  getAdminDashboard,
  getUsers,
  updateUserStatus,
  getRestaurants,
  getNgos,
  getPendingVerifications,
  approveVerification,
  rejectVerification,
  getListings,
  removeListing,
  getOrders,
  getDonations,
  getComplaints,
  resolveComplaint,
  getAnalytics,
} from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/users', getUsers);
router.patch('/users/:id/status', updateUserStatus);
router.get('/restaurants', getRestaurants);
router.get('/ngos', getNgos);
router.get('/verifications', getPendingVerifications);
router.patch('/verifications/:id/approve', approveVerification);
router.patch('/verifications/:id/reject', rejectVerification);
router.get('/listings', getListings);
router.patch('/listings/:id/remove', removeListing);
router.get('/orders', getOrders);
router.get('/donations', getDonations);
router.get('/complaints', getComplaints);
router.patch('/complaints/:id/resolve', resolveComplaint);
router.get('/analytics', getAnalytics);

export default router;
