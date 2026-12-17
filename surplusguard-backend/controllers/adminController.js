import mongoose from 'mongoose';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import DonationRequest from '../models/DonationRequest.js';
import Complaint from '../models/Complaint.js';
import AuditLog from '../models/AuditLog.js';
import ActivityHistory from '../models/ActivityHistory.js';
import { AppError, asyncHandler, escapeRegex, sendSuccess } from '../utils/apiResponse.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { recordActivity } from '../services/activityService.js';
import {
  getAllowedNgoStatuses,
  getAllowedRestaurantStatuses,
  isDemoModeEnabled,
} from '../utils/demoMode.js';
import { isLLMConfigured } from '../services/aiProviderService.js';
import { cleanDemoData } from '../seed/cleanDemoData.js';
import { seedDemoData } from '../seed/seedDemoData.js';

const estimateKgFromUnits = (byUnit = {}) => {
  const totalKg = Object.entries(byUnit).reduce((sum, [unit, qty]) => {
    const val = Number(qty || 0);
    return sum + (unit === 'kg' ? val : val * 0.45);
  }, 0);
  return Number(totalKg.toFixed(1));
};

const getPagination = (query) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
};

/**
 * Resolve verification target from either a Restaurant ID or a User ID.
 */
const resolveVerificationTarget = async (id) => {
  let restaurant = await Restaurant.findById(id);
  if (restaurant) {
    const user = await User.findById(restaurant.userId);
    if (!user) throw new AppError('Associated user account not found.', 404);
    return { user, restaurant };
  }

  const user = await User.findById(id);
  if (!user) {
    throw new AppError('Account or restaurant verification record not found.', 404);
  }

  if (!['restaurant', 'ngo'].includes(user.role)) {
    throw new AppError('Only restaurant and NGO accounts require admin verification.', 400);
  }

  if (user.role === 'restaurant') {
    restaurant = await Restaurant.findOne({ userId: user._id });
  }

  return { user, restaurant };
};

/**
 * Aggregate completed food quantities grouped strictly by unit (never equating counts to weights).
 */
const calculateCompletedFoodByUnit = async () => {
  const [orderUnitAgg, donationUnitAgg] = await Promise.all([
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'foodlistings',
          localField: 'items.foodListingId',
          foreignField: '_id',
          as: 'listing',
        },
      },
      { $unwind: { path: '$listing', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$listing.quantityUnit', 'portions'] },
          quantity: { $sum: '$items.quantity' },
        },
      },
    ]),
    DonationRequest.aggregate([
      { $match: { status: 'completed' } },
      {
        $lookup: {
          from: 'foodlistings',
          localField: 'foodListingId',
          foreignField: '_id',
          as: 'listing',
        },
      },
      { $unwind: { path: '$listing', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$listing.quantityUnit', 'portions'] },
          quantity: { $sum: '$requestedQuantity' },
        },
      },
    ]),
  ]);

  const byUnit = {};
  for (const row of orderUnitAgg) {
    byUnit[row._id] = (byUnit[row._id] || 0) + row.quantity;
  }
  for (const row of donationUnitAgg) {
    byUnit[row._id] = (byUnit[row._id] || 0) + row.quantity;
  }

  return byUnit;
};

export const getAdminDashboard = asyncHandler(async (_req, res) => {
  await processListingExpirations();

  const [
    totalCustomers,
    totalUsers,
    totalRestaurants,
    activeRestaurants,
    pendingRestaurants,
    verifiedRestaurants,
    demoVerifiedRestaurants,
    totalNgos,
    activeNgos,
    pendingNgos,
    verifiedNgos,
    demoVerifiedNgos,
    totalListings,
    activeListings,
    expiredListings,
    discountedListingsCount,
    donationListingsCount,
    totalOrders,
    completedOrders,
    totalDonations,
    completedDonations,
    openComplaints,
    orderRevenueAgg,
    donationMealsAgg,
    orderMealsAgg,
    totalFoodCollectedByUnit,
  ] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({}),
    Restaurant.countDocuments({}),
    Restaurant.countDocuments({ verificationStatus: { $in: getAllowedRestaurantStatuses() } }),
    Restaurant.countDocuments({ verificationStatus: 'pending' }),
    Restaurant.countDocuments({ verificationStatus: 'verified' }),
    Restaurant.countDocuments({ verificationStatus: 'demo_verified' }),
    User.countDocuments({ role: 'ngo' }),
    User.countDocuments({
      role: 'ngo',
      accountStatus: 'active',
      verificationStatus: { $in: getAllowedNgoStatuses() },
    }),
    User.countDocuments({ role: 'ngo', verificationStatus: 'pending' }),
    User.countDocuments({ role: 'ngo', verificationStatus: 'verified', isVerified: true }),
    User.countDocuments({ role: 'ngo', verificationStatus: 'demo_verified' }),
    FoodListing.countDocuments({ status: { $ne: 'removed' } }),
    FoodListing.countDocuments({
      status: { $in: ['available', 'partially_reserved'] },
      quantityAvailable: { $gt: 0 },
      pickupDeadline: { $gt: new Date() },
    }),
    FoodListing.countDocuments({ status: 'expired' }),
    FoodListing.countDocuments({ listingType: 'discounted', status: { $ne: 'removed' } }),
    FoodListing.countDocuments({ listingType: 'donation', status: { $ne: 'removed' } }),
    Order.countDocuments({}),
    Order.countDocuments({ orderStatus: 'completed' }),
    DonationRequest.countDocuments({}),
    DonationRequest.countDocuments({ status: 'completed' }),
    Complaint.countDocuments({ status: { $in: ['open', 'under_review'] } }),
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      { $group: { _id: null, revenueGenerated: { $sum: '$totalAmount' } } },
    ]),
    DonationRequest.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, beneficiaries: { $sum: '$numberOfBeneficiaries' } } },
    ]),
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      { $unwind: '$items' },
      { $group: { _id: null, units: { $sum: '$items.quantity' } } },
    ]),
    calculateCompletedFoodByUnit(),
  ]);

  const foodRescuedKg = estimateKgFromUnits(totalFoodCollectedByUnit);
  const estimatedMealsServed =
    (donationMealsAgg[0]?.beneficiaries || 0) + (orderMealsAgg[0]?.units || 0);
  const revenueGenerated = Number((orderRevenueAgg[0]?.revenueGenerated || 0).toFixed(2));

  return sendSuccess(res, 200, 'Admin dashboard statistics retrieved', {
    totalCustomers,
    totalUsers,
    totalRestaurants,
    activeRestaurants,
    pendingRestaurants,
    verifiedRestaurants,
    demoVerifiedRestaurants,
    totalNgos,
    activeNgos,
    pendingNgos,
    verifiedNgos,
    demoVerifiedNgos,
    totalListings,
    activeListings,
    expiredListings,
    discountedListingsCount,
    donationListingsCount,
    totalOrders,
    completedOrders,
    totalDonations,
    completedDonations,
    openComplaints,
    foodRescuedKg,
    estimatedMealsServed,
    revenueGenerated,
    demoMode: isDemoModeEnabled(),
    totalFoodCollectedByUnit,
  });
});

export const getUsers = asyncHandler(async (req, res) => {
  const { role, accountStatus, verificationStatus, search } = req.query;
  const query = {};
  if (role) query.role = role;
  if (accountStatus) query.accountStatus = accountStatus;
  if (verificationStatus) query.verificationStatus = verificationStatus;
  if (search) {
    const safe = escapeRegex(String(search).trim());
    if (safe) {
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } },
        { address: { $regex: safe, $options: 'i' } },
      ];
    }
  }

  const { page, limit, skip } = getPagination(req.query);
  const [users, total] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Users retrieved successfully', {
    users,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const { accountStatus } = req.body;
  if (!['active', 'suspended', 'deactivated'].includes(accountStatus)) {
    throw new AppError('accountStatus must be active, suspended, or deactivated.', 400);
  }

  if (req.user._id.equals(req.params.id)) {
    throw new AppError('You cannot suspend or deactivate your own admin account.', 400);
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  user.accountStatus = accountStatus;
  await user.save();

  await createNotification({
    userId: user._id,
    title: 'Account Status Updated',
    message: `Your SurplusGuard account status has been updated to "${accountStatus}" by an administrator.`,
    type: 'system',
    relatedId: user._id,
    relatedModel: 'User',
  });

  return sendSuccess(res, 200, `User account status updated to ${accountStatus}`, {
    user: user.toJSON(),
  });
});

export const getRestaurants = asyncHandler(async (req, res) => {
  const { verificationStatus, search } = req.query;
  const query = {};
  if (verificationStatus) query.verificationStatus = verificationStatus;
  if (search) {
    const safe = escapeRegex(String(search).trim());
    if (safe) {
      query.$or = [
        { restaurantName: { $regex: safe, $options: 'i' } },
        { ownerName: { $regex: safe, $options: 'i' } },
        { address: { $regex: safe, $options: 'i' } },
        { foodSafetyLicenseNumber: { $regex: safe, $options: 'i' } },
      ];
    }
  }

  const { page, limit, skip } = getPagination(req.query);
  const [restaurants, total] = await Promise.all([
    Restaurant.find(query)
      .populate('userId', 'name email phone accountStatus isVerified verificationStatus isDemo')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Restaurant.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Restaurants retrieved successfully', {
    restaurants,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const updateRestaurantAccountStatus = asyncHandler(async (req, res) => {
  const { accountStatus, notes = '' } = req.body;
  if (!['active', 'suspended', 'deactivated'].includes(accountStatus)) {
    throw new AppError('accountStatus must be active, suspended, or deactivated.', 400);
  }

  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  const owner = await User.findById(restaurant.userId);
  if (!owner) {
    throw new AppError('Owning restaurant user account not found.', 404);
  }

  owner.accountStatus = accountStatus;
  if (accountStatus === 'suspended') {
    restaurant.violationHistory = restaurant.violationHistory || [];
    restaurant.violationHistory.push({
      action: 'account_suspended',
      reason: notes || 'Suspended by platform administrator',
      actorId: req.user._id,
      timestamp: new Date(),
    });
    await FoodListing.updateMany(
      { restaurantId: restaurant._id, status: { $in: ['available', 'partially_reserved'] } },
      { $set: { status: 'paused' } }
    );
  }
  await Promise.all([owner.save(), restaurant.save()]);

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'admin',
    action: `restaurant.account_${accountStatus}`,
    entityType: 'Restaurant',
    entityId: restaurant._id,
    summary: `Restaurant "${restaurant.restaurantName}" set to ${accountStatus}${notes ? ` (${notes})` : ''}`,
    ipAddress: req.ip,
  });

  await createNotification({
    userId: owner._id,
    title: 'Restaurant Account Status Updated',
    message: `Your restaurant account status is now "${accountStatus}". ${notes}`,
    type: 'system',
    relatedId: restaurant._id,
    relatedModel: 'Restaurant',
  });

  return sendSuccess(res, 200, `Restaurant account status updated to ${accountStatus}`, {
    restaurant,
    owner: owner.toJSON(),
  });
});

export const getNgos = asyncHandler(async (req, res) => {
  const { verificationStatus, accountStatus, search } = req.query;
  const query = { role: 'ngo' };
  if (verificationStatus) query.verificationStatus = verificationStatus;
  if (accountStatus) query.accountStatus = accountStatus;
  if (search) {
    const safe = escapeRegex(String(search).trim());
    if (safe) {
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } },
        { address: { $regex: safe, $options: 'i' } },
        { 'ngoDetails.organizationName': { $regex: safe, $options: 'i' } },
        { 'ngoDetails.registrationNumber': { $regex: safe, $options: 'i' } },
      ];
    }
  }

  const { page, limit, skip } = getPagination(req.query);
  const [ngos, total] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'NGOs retrieved successfully', {
    ngos,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const getPendingVerifications = asyncHandler(async (req, res) => {
  const statusFilter = req.query.status || 'pending';

  const [restaurants, ngos] = await Promise.all([
    Restaurant.find({ verificationStatus: statusFilter })
      .populate('userId', 'name email phone verificationStatus isVerified createdAt')
      .sort({ createdAt: -1 }),
    User.find({ role: 'ngo', verificationStatus: statusFilter }).sort({ createdAt: -1 }),
  ]);

  return sendSuccess(res, 200, 'Verification queue retrieved successfully', {
    restaurants,
    ngos,
  });
});

export const approveVerification = asyncHandler(async (req, res) => {
  const { user, restaurant } = await resolveVerificationTarget(req.params.id);
  const notes = req.body?.notes || 'Verified by administrator';

  const now = new Date();
  const prevStatus = restaurant?.verificationStatus || user.verificationStatus;
  user.isVerified = true;
  user.verificationStatus = 'verified';
  user.verificationNotes = notes;
  user.approvedAt = now;
  await user.save();

  if (restaurant) {
    restaurant.verificationStatus = 'verified';
    restaurant.verificationNotes = notes;
    restaurant.approvedAt = now;
    await restaurant.save();
  }

  await recordActivity({
    entityType: restaurant ? 'restaurant' : 'ngo',
    entityId: restaurant ? restaurant._id : user._id,
    actorId: req.user._id,
    actorRole: 'admin',
    action: restaurant ? 'restaurant.approved' : 'ngo.approved',
    description: `Administrator approved ${restaurant ? restaurant.restaurantName : user.ngoDetails?.organizationName || user.name}`,
    previousStatus: prevStatus,
    newStatus: 'verified',
  });

  await createNotification({
    userId: user._id,
    title: 'Account Verified',
    message: 'Congratulations! Your SurplusGuard account has been verified by an administrator.',
    type: 'verification_approved',
    relatedId: restaurant ? restaurant._id : user._id,
    relatedModel: restaurant ? 'Restaurant' : 'User',
  });

  return sendSuccess(res, 200, 'Account verification approved', {
    user: user.toJSON(),
    restaurant,
  });
});

export const rejectVerification = asyncHandler(async (req, res) => {
  const { user, restaurant } = await resolveVerificationTarget(req.params.id);
  const notes = req.body?.reason || req.body?.notes || 'Verification rejected by administrator';

  const now = new Date();
  const prevStatus = restaurant?.verificationStatus || user.verificationStatus;
  user.isVerified = false;
  user.verificationStatus = 'rejected';
  user.verificationNotes = notes;
  user.rejectedAt = now;
  await user.save();

  if (restaurant) {
    restaurant.verificationStatus = 'rejected';
    restaurant.verificationNotes = notes;
    restaurant.rejectedAt = now;
    await restaurant.save();
  }

  await recordActivity({
    entityType: restaurant ? 'restaurant' : 'ngo',
    entityId: restaurant ? restaurant._id : user._id,
    actorId: req.user._id,
    actorRole: 'admin',
    action: restaurant ? 'restaurant.rejected' : 'ngo.rejected',
    description: `Administrator rejected ${restaurant ? restaurant.restaurantName : user.ngoDetails?.organizationName || user.name}: ${notes}`,
    previousStatus: prevStatus,
    newStatus: 'rejected',
  });

  await createNotification({
    userId: user._id,
    title: 'Account Verification Rejected',
    message: `Your SurplusGuard verification was rejected. Reason: ${notes}`,
    type: 'verification_rejected',
    relatedId: restaurant ? restaurant._id : user._id,
    relatedModel: restaurant ? 'Restaurant' : 'User',
  });

  return sendSuccess(res, 200, 'Account verification rejected', {
    user: user.toJSON(),
    restaurant,
  });
});

export const updateNgoVerificationStatus = asyncHandler(async (req, res) => {
  const { verificationStatus, notes = '' } = req.body;
  const allowedStatuses = ['pending', 'under_review', 'verified', 'rejected', 'suspended'];
  if (!allowedStatuses.includes(verificationStatus)) {
    throw new AppError(
      `verificationStatus must be one of: ${allowedStatuses.join(', ')}`,
      400
    );
  }

  const user = await User.findOne({ _id: req.params.id, role: 'ngo' });
  if (!user) {
    throw new AppError('NGO account not found.', 404);
  }

  const prevStatus = user.verificationStatus;
  user.verificationStatus = verificationStatus;
  user.isVerified = verificationStatus === 'verified';
  if (verificationStatus === 'verified') user.approvedAt = new Date();
  if (verificationStatus === 'rejected') user.rejectedAt = new Date();
  if (verificationStatus === 'suspended') {
    user.accountStatus = 'suspended';
  } else if (user.accountStatus === 'suspended' && verificationStatus === 'verified') {
    user.accountStatus = 'active';
  }
  if (notes) {
    user.verificationNotes = notes;
  }
  await user.save();

  await recordActivity({
    entityType: 'ngo',
    entityId: user._id,
    actorId: req.user._id,
    actorRole: 'admin',
    action: `ngo.verification_${verificationStatus}`,
    description: `NGO verification updated to ${verificationStatus}${notes ? ` (${notes})` : ''}`,
    previousStatus: prevStatus,
    newStatus: verificationStatus,
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'admin',
    action: `ngo.verification_${verificationStatus}`,
    entityType: 'User',
    entityId: user._id,
    summary: `NGO verification updated to ${verificationStatus}${notes ? ` (${notes})` : ''}`,
    ipAddress: req.ip,
  });

  await createNotification({
    userId: user._id,
    title: 'NGO Verification Status Updated',
    message: `Your organization verification status is now "${verificationStatus.replace(/_/g, ' ')}". ${notes}`,
    type: verificationStatus === 'verified' ? 'verification_approved' : 'system',
    relatedId: user._id,
    relatedModel: 'User',
  });

  return sendSuccess(res, 200, `NGO verification status updated to ${verificationStatus}`, {
    ngo: user.toJSON(),
  });
});

export const getListings = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const { status, listingType, search } = req.query;
  const query = {};
  if (status) query.status = status;
  if (listingType) query.listingType = listingType;
  if (search) {
    const safe = escapeRegex(String(search).trim());
    if (safe) {
      query.$or = [
        { foodName: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }
  }

  const { page, limit, skip } = getPagination(req.query);
  const [listings, total] = await Promise.all([
    FoodListing.find(query)
      .populate('restaurantId', 'restaurantName verificationStatus address isDemo')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    FoodListing.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'All food listings retrieved', {
    listings,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const removeListing = asyncHandler(async (req, res) => {
  const listing = await FoodListing.findById(req.params.id);
  if (!listing) {
    throw new AppError('Food listing not found.', 404);
  }

  const reason = req.body?.reason || 'Removed by platform administrator';
  listing.status = 'removed';
  listing.quantityAvailable = 0;
  listing.removedReason = reason;
  listing.auditHistory = listing.auditHistory || [];
  listing.auditHistory.push({
    action: 'admin_removed',
    actorId: req.user._id,
    actorRole: 'admin',
    summary: reason,
    timestamp: new Date(),
  });
  await listing.save();

  const restaurant = await Restaurant.findById(listing.restaurantId);
  if (restaurant) {
    restaurant.violationCount = (restaurant.violationCount || 0) + 1;
    restaurant.violationHistory = restaurant.violationHistory || [];
    restaurant.violationHistory.push({
      action: 'listing_removed',
      reason,
      listingId: listing._id,
      actorId: req.user._id,
      timestamp: new Date(),
    });
    await restaurant.save();
  }
  if (restaurant?.userId) {
    await createNotification({
      userId: restaurant.userId,
      title: 'Listing Removed by Admin',
      message: `Your listing "${listing.foodName}" was removed. Reason: ${reason}`,
      type: 'system',
      relatedId: listing._id,
      relatedModel: 'FoodListing',
    });
  }

  return sendSuccess(res, 200, 'Food listing removed by administrator', { listing });
});

export const suspendListing = asyncHandler(async (req, res) => {
  const listing = await FoodListing.findById(req.params.id);
  if (!listing) {
    throw new AppError('Food listing not found.', 404);
  }

  const shouldSuspend = req.body?.suspend !== false;
  const reason = req.body?.reason || 'Suspended pending safety or policy investigation';

  if (shouldSuspend) {
    if (['removed', 'completed', 'expired'].includes(listing.status)) {
      throw new AppError(`Cannot suspend a listing that is already ${listing.status}.`, 400);
    }
    listing.status = 'suspended';
    listing.suspendedReason = reason;
    listing.suspendedAt = new Date();
    listing.suspendedBy = req.user._id;
    listing.auditHistory = listing.auditHistory || [];
    listing.auditHistory.push({
      action: 'admin_suspended',
      actorId: req.user._id,
      actorRole: 'admin',
      summary: reason,
      timestamp: new Date(),
    });
  } else {
    if (listing.status !== 'suspended') {
      throw new AppError('Listing is not currently suspended.', 400);
    }
    listing.status = 'available';
    listing.syncStatus();
    listing.auditHistory = listing.auditHistory || [];
    listing.auditHistory.push({
      action: 'admin_unsuspended',
      actorId: req.user._id,
      actorRole: 'admin',
      summary: reason || 'Investigation cleared by administrator',
      timestamp: new Date(),
    });
  }

  await listing.save();

  const restaurant = await Restaurant.findById(listing.restaurantId);
  if (shouldSuspend && restaurant) {
    restaurant.violationCount = (restaurant.violationCount || 0) + 1;
    restaurant.violationHistory = restaurant.violationHistory || [];
    restaurant.violationHistory.push({
      action: 'listing_suspended',
      reason,
      listingId: listing._id,
      actorId: req.user._id,
      timestamp: new Date(),
    });
    await restaurant.save();
  }

  if (restaurant?.userId) {
    await createNotification({
      userId: restaurant.userId,
      title: shouldSuspend ? 'Listing Suspended Pending Investigation' : 'Listing Suspension Lifted',
      message: shouldSuspend
        ? `Your listing "${listing.foodName}" has been suspended pending review. Reason: ${reason}`
        : `Your listing "${listing.foodName}" has been cleared and restored.`,
      type: 'system',
      relatedId: listing._id,
      relatedModel: 'FoodListing',
    });
  }

  return sendSuccess(
    res,
    200,
    shouldSuspend ? 'Listing suspended pending investigation' : 'Listing restored after investigation',
    { listing }
  );
});

export const getActivityLogs = asyncHandler(async (_req, res) => {
  const [activityRecords, storedAuditLogs, recentListings, recentComplaints, recentOrders, recentDonations] = await Promise.all([
    ActivityHistory.find({})
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(25)
      .select('action entityType entityId summary actorRole createdAt'),
    FoodListing.find({ 'auditHistory.0': { $exists: true } })
      .sort({ updatedAt: -1 })
      .limit(20)
      .select('foodName auditHistory restaurantId')
      .populate('restaurantId', 'restaurantName'),
    Complaint.find({})
      .sort({ updatedAt: -1 })
      .limit(15)
      .select('category status description createdAt resolvedAt reportedBy')
      .populate('reportedBy', 'name role'),
    Order.find({})
      .sort({ updatedAt: -1 })
      .limit(15)
      .select('orderId orderStatus orderedAt pickedUpAt totalAmount'),
    DonationRequest.find({})
      .sort({ updatedAt: -1 })
      .limit(15)
      .select('donationId status orderedAt pickedUpAt requestedQuantity'),
  ]);

  const events = [];
  for (const act of activityRecords) {
    events.push({
      type: 'activity_history',
      entityType: act.entityType,
      entityId: act.entityId,
      action: act.action,
      title: `${act.entityType.toUpperCase()} • ${act.action.replace(/\./g, ' ')}`,
      detail: act.description,
      previousStatus: act.previousStatus,
      newStatus: act.newStatus,
      actorRole: act.actorRole || 'system',
      timestamp: act.createdAt,
    });
  }
  for (const log of storedAuditLogs) {
    events.push({
      type: 'audit_log',
      action: log.action,
      title: `${log.entityType} (${log.entityId || 'record'})`,
      detail: log.summary,
      actorRole: log.actorRole || 'system',
      timestamp: log.createdAt,
    });
  }
  for (const l of recentListings) {
    for (const h of (l.auditHistory || []).slice(-3)) {
      events.push({
        type: 'listing_audit',
        action: h.action,
        title: `${l.foodName} (${l.restaurantId?.restaurantName || 'Kitchen'})`,
        detail: h.summary || h.action,
        actorRole: h.actorRole || 'restaurant',
        timestamp: h.timestamp || l.updatedAt,
      });
    }
  }
  for (const c of recentComplaints) {
    events.push({
      type: 'complaint',
      action: c.status,
      title: `Complaint: ${c.category.replace(/_/g, ' ')}`,
      detail: `${c.reportedBy?.name || 'User'} (${c.reportedBy?.role || 'user'}) — ${c.description?.slice(0, 90)}`,
      actorRole: c.reportedBy?.role || 'user',
      timestamp: c.resolvedAt || c.createdAt,
    });
  }
  for (const o of recentOrders) {
    events.push({
      type: 'order',
      action: o.orderStatus,
      title: `Order ${o.orderId}`,
      detail: `Status: ${o.orderStatus} • ₹${o.totalAmount}`,
      actorRole: 'customer',
      timestamp: o.pickedUpAt || o.orderedAt || o.createdAt,
    });
  }
  for (const d of recentDonations) {
    events.push({
      type: 'donation',
      action: d.status,
      title: `Donation ${d.donationId}`,
      detail: `Status: ${d.status} • ${d.requestedQuantity} units`,
      actorRole: 'ngo',
      timestamp: d.pickedUpAt || d.orderedAt || d.createdAt,
    });
  }

  events.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

  return sendSuccess(res, 200, 'Platform activity logs retrieved', {
    logs: events.slice(0, 50),
  });
});

export const getOrders = asyncHandler(async (req, res) => {
  const { orderStatus } = req.query;
  const query = {};
  if (orderStatus) query.orderStatus = orderStatus;

  const { page, limit, skip } = getPagination(req.query);
  const [orders, total] = await Promise.all([
    Order.find(query)
      .populate('customerId', 'name email')
      .populate('restaurantId', 'restaurantName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Orders retrieved successfully', {
    orders,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const getDonations = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const query = {};
  if (status) query.status = status;

  const { page, limit, skip } = getPagination(req.query);
  const [donations, total] = await Promise.all([
    DonationRequest.find(query)
      .populate('ngoId', 'name email phone address ngoDetails verificationStatus isDemo')
      .populate('restaurantId', 'restaurantName address phone verificationStatus isDemo')
      .populate('foodListingId', 'foodName quantityUnit pickupDeadline status foodImage')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    DonationRequest.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Donations retrieved successfully', {
    donations,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const getComplaints = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const query = {};
  if (status) query.status = status;

  const { page, limit, skip } = getPagination(req.query);
  const [complaints, total] = await Promise.all([
    Complaint.find(query)
      .populate('reportedBy', 'name email role')
      .populate('relatedOrderId', 'orderId orderStatus')
      .populate('relatedListingId', 'foodName')
      .populate('relatedDonationId', 'donationId status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Complaint.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Complaints retrieved successfully', {
    complaints,
    pagination: { total, page, limit, pages: Math.ceil(total / limit) },
  });
});

export const resolveComplaint = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) {
    throw new AppError('Complaint not found.', 404);
  }

  const { status = 'resolved', adminResponse, issueRefund = false } = req.body;
  if (!['resolved', 'dismissed', 'under_review'].includes(status)) {
    throw new AppError('Invalid complaint resolution status.', 400);
  }

  complaint.status = status;
  complaint.adminResponse = adminResponse || 'Reviewed and resolved by administrator.';
  complaint.resolvedBy = req.user._id;
  complaint.investigationNotes = complaint.investigationNotes || [];
  complaint.investigationNotes.push({
    note: `${status}: ${complaint.adminResponse}`,
    actorId: req.user._id,
    timestamp: new Date(),
  });
  if (['resolved', 'dismissed'].includes(status)) {
    complaint.resolvedAt = new Date();
  }
  await complaint.save();

  if (issueRefund && complaint.relatedOrderId) {
    await Promise.all([
      Order.findByIdAndUpdate(complaint.relatedOrderId, {
        paymentStatus: 'refunded',
      }),
      Payment.updateMany(
        { orderId: complaint.relatedOrderId, paymentStatus: 'paid' },
        { paymentStatus: 'refunded' }
      ),
    ]);
  }

  await createNotification({
    userId: complaint.reportedBy,
    title: 'Complaint Updated',
    message: `Your complaint status is now "${complaint.status}". Admin response: ${complaint.adminResponse}`,
    type: 'complaint_resolved',
    relatedId: complaint._id,
    relatedModel: 'Complaint',
  });

  return sendSuccess(res, 200, 'Complaint updated successfully', { complaint });
});

/**
 * Analytics calculated strictly from actual completed orders and completed donations,
 * never from uncompleted or merely published listings.
 */
export const getAnalytics = asyncHandler(async (_req, res) => {
  const [
    orderSummary,
    donationSummary,
    completedFoodByUnit,
    listingAgg,
    savingsAgg,
    orderTimelineAgg,
    donationTimelineAgg,
    donationByLocationAgg,
    activeRestaurantsCount,
    activeNgosCount,
  ] = await Promise.all([
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      {
        $group: {
          _id: null,
          completedOrdersCount: { $sum: 1 },
          totalRevenueRecovered: { $sum: '$totalAmount' },
          totalItemsSold: {
            $sum: {
              $reduce: {
                input: '$items',
                initialValue: 0,
                in: { $add: ['$$value', '$$this.quantity'] },
              },
            },
          },
        },
      },
    ]),
    DonationRequest.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: null,
          completedDonationsCount: { $sum: 1 },
          totalDonatedUnits: { $sum: '$requestedQuantity' },
          totalBeneficiariesServed: { $sum: '$numberOfBeneficiaries' },
        },
      },
    ]),
    calculateCompletedFoodByUnit(),
    FoodListing.aggregate([
      {
        $group: {
          _id: '$listingType',
          totalListedUnits: {
            $sum: { $add: ['$quantityAvailable', '$quantityReserved', '$quantityCompleted'] },
          },
          totalCompletedUnits: { $sum: '$quantityCompleted' },
        },
      },
    ]),
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          customerSavings: {
            $sum: {
              $multiply: [
                {
                  $max: [
                    0,
                    {
                      $subtract: [
                        { $ifNull: ['$items.originalUnitPrice', '$items.unitPrice'] },
                        '$items.unitPrice',
                      ],
                    },
                  ],
                },
                '$items.quantity',
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: { $ifNull: ['$pickedUpAt', '$createdAt'] } } },
          orders: { $sum: 1 },
          revenue: { $sum: '$totalAmount' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 14 },
    ]),
    DonationRequest.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: { $ifNull: ['$completedAt', '$createdAt'] } } },
          donations: { $sum: 1 },
          units: { $sum: '$requestedQuantity' },
          beneficiaries: { $sum: '$numberOfBeneficiaries' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 14 },
    ]),
    DonationRequest.aggregate([
      {
        $lookup: {
          from: 'restaurants',
          localField: 'restaurantId',
          foreignField: '_id',
          as: 'restaurant',
        },
      },
      { $unwind: { path: '$restaurant', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$restaurant.address', 'Unknown Location'] },
          totalRequests: { $sum: 1 },
          completedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          totalUnits: { $sum: '$requestedQuantity' },
        },
      },
      { $sort: { totalRequests: -1 } },
      { $limit: 10 },
    ]),
    Restaurant.countDocuments({ verificationStatus: { $in: getAllowedRestaurantStatuses() } }),
    User.countDocuments({
      role: 'ngo',
      accountStatus: 'active',
      verificationStatus: { $in: getAllowedNgoStatuses() },
    }),
  ]);

  const ordersStats = orderSummary[0] || {
    completedOrdersCount: 0,
    totalRevenueRecovered: 0,
    totalItemsSold: 0,
  };

  const donationsStats = donationSummary[0] || {
    completedDonationsCount: 0,
    totalDonatedUnits: 0,
    totalBeneficiariesServed: 0,
  };

  const listedByType = {
    discounted: { totalListedUnits: 0, totalCompletedUnits: 0 },
    donation: { totalListedUnits: 0, totalCompletedUnits: 0 },
  };
  for (const row of listingAgg) {
    if (listedByType[row._id]) {
      listedByType[row._id] = {
        totalListedUnits: row.totalListedUnits,
        totalCompletedUnits: row.totalCompletedUnits,
      };
    }
  }

  // Merge timeline dates cleanly
  const timelineMap = new Map();
  for (const row of orderTimelineAgg) {
    timelineMap.set(row._id, {
      date: row._id,
      orders: row.orders,
      revenue: row.revenue,
      donations: 0,
      donatedUnits: 0,
    });
  }
  for (const row of donationTimelineAgg) {
    const existing = timelineMap.get(row._id) || {
      date: row._id,
      orders: 0,
      revenue: 0,
      donations: 0,
      donatedUnits: 0,
    };
    existing.donations = row.donations;
    existing.donatedUnits = row.units;
    timelineMap.set(row._id, existing);
  }
  const timeline = Array.from(timelineMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const donationsByLocation = donationByLocationAgg.map((row) => ({
    location: row._id.split(',').slice(-2).join(',').trim() || row._id,
    totalRequests: row.totalRequests,
    completedRequests: row.completedRequests,
    totalUnits: row.totalUnits,
  }));

  const foodRescuedKg = estimateKgFromUnits(completedFoodByUnit);
  const estimatedMealsServed =
    (donationsStats.totalBeneficiariesServed || 0) + (ordersStats.totalItemsSold || 0);

  return sendSuccess(res, 200, 'Platform analytics retrieved from completed transactions', {
    completedOrders: {
      count: ordersStats.completedOrdersCount,
      revenueRecovered: Number((ordersStats.totalRevenueRecovered || 0).toFixed(2)),
      itemsSoldCount: ordersStats.totalItemsSold,
    },
    completedDonations: {
      count: donationsStats.completedDonationsCount,
      donatedUnitsCount: donationsStats.totalDonatedUnits,
      beneficiariesServed: donationsStats.totalBeneficiariesServed,
    },
    completedFoodByUnit,
    listedVsCollected: listedByType,
    customerSavings: Number((savingsAgg[0]?.customerSavings || 0).toFixed(2)),
    foodRescuedKg,
    estimatedMealsServed,
    timeline,
    donationsByLocation,
    partnerActivity: {
      activeRestaurants: activeRestaurantsCount,
      activeNgos: activeNgosCount,
    },
  });
});

export const getDemoStatus = asyncHandler(async (_req, res) => {
  const [
    demoRestaurants,
    demoNgos,
    demoCustomers,
    demoListings,
    demoOrders,
    demoDonations,
    totalUsers,
    totalListings,
  ] = await Promise.all([
    Restaurant.countDocuments({ isDemo: true }),
    User.countDocuments({ role: 'ngo', isDemo: true }),
    User.countDocuments({ role: 'customer', isDemo: true }),
    FoodListing.countDocuments({ isDemo: true }),
    Order.countDocuments({ isDemo: true }),
    DonationRequest.countDocuments({ isDemo: true }),
    User.countDocuments({}),
    FoodListing.countDocuments({}),
  ]);

  return sendSuccess(res, 200, 'Demo & system configuration status retrieved', {
    demoMode: isDemoModeEnabled(),
    dbConnected: mongoose.connection.readyState === 1,
    llmConfigured: isLLMConfigured(),
    demoCounts: {
      restaurants: demoRestaurants,
      ngos: demoNgos,
      customers: demoCustomers,
      listings: demoListings,
      orders: demoOrders,
      donations: demoDonations,
    },
    totalCounts: {
      users: totalUsers,
      listings: totalListings,
    },
  });
});

export const triggerDemoSeed = asyncHandler(async (req, res) => {
  const refresh = Boolean(req.body?.refresh);
  const summary = await seedDemoData({ refresh });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'admin',
    action: refresh ? 'admin.demo_refreshed' : 'admin.demo_seeded',
    entityType: 'System',
    summary: `Administrator triggered ${refresh ? 'demo refresh' : 'idempotent demo seed'}`,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Demo dataset operation completed cleanly', { summary });
});

export const triggerDemoClean = asyncHandler(async (req, res) => {
  const summary = await cleanDemoData();

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'admin',
    action: 'admin.demo_cleaned',
    entityType: 'System',
    summary: 'Administrator cleaned non-admin isDemo records cleanly',
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Non-admin demo records cleaned successfully', { summary });
});
