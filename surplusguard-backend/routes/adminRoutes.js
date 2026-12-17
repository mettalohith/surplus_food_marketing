import express from 'express';
import {
  getAdminDashboard,
  getUsers,
  updateUserStatus,
  getRestaurants,
  updateRestaurantAccountStatus,
  getNgos,
  getPendingVerifications,
  approveVerification,
  rejectVerification,
  updateNgoVerificationStatus,
  getListings,
  removeListing,
  suspendListing,
  getOrders,
  getDonations,
  getComplaints,
  resolveComplaint,
  getAnalytics,
  getActivityLogs,
  getDemoStatus,
  triggerDemoSeed,
  triggerDemoClean,
} from '../controllers/adminController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/users', getUsers);
router.patch('/users/:id/status', updateUserStatus);
router.get('/restaurants', getRestaurants);
router.patch('/restaurants/:id/status', updateRestaurantAccountStatus);
router.get('/ngos', getNgos);
router.get('/verifications', getPendingVerifications);
router.patch('/verifications/:id/approve', approveVerification);
router.patch('/verifications/:id/reject', rejectVerification);
router.patch('/ngos/:id/verification', updateNgoVerificationStatus);
router.get('/listings', getListings);
router.patch('/listings/:id/suspend', suspendListing);
router.patch('/listings/:id/remove', removeListing);
router.get('/orders', getOrders);
router.get('/donations', getDonations);
router.get('/complaints', getComplaints);
router.patch('/complaints/:id/resolve', resolveComplaint);
router.get('/analytics', getAnalytics);
router.get('/activity-logs', getActivityLogs);
router.get('/audit-logs', getActivityLogs);
router.get('/demo-status', getDemoStatus);
router.post('/demo/seed', triggerDemoSeed);
router.post('/demo/clean', triggerDemoClean);

export default router;
