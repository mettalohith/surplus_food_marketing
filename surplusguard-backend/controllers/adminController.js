import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import Complaint from '../models/Complaint.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';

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
    verifiedRestaurants,
    verifiedNgos,
    activeListings,
    completedOrders,
    completedDonations,
    totalFoodCollectedByUnit,
  ] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({}),
    Restaurant.countDocuments({ verificationStatus: 'verified' }),
    User.countDocuments({ role: 'ngo', verificationStatus: 'verified', isVerified: true }),
    FoodListing.countDocuments({
      status: { $in: ['available', 'partially_reserved'] },
      quantityAvailable: { $gt: 0 },
      pickupDeadline: { $gt: new Date() },
    }),
    Order.countDocuments({ orderStatus: 'completed' }),
    DonationRequest.countDocuments({ status: 'completed' }),
    calculateCompletedFoodByUnit(),
  ]);

  return sendSuccess(res, 200, 'Admin dashboard statistics retrieved', {
    totalCustomers,
    totalUsers,
    verifiedRestaurants,
    verifiedNgos,
    activeListings,
    completedOrders,
    completedDonations,
    totalFoodCollectedByUnit,
  });
});

export const getUsers = asyncHandler(async (req, res) => {
  const { role, accountStatus, verificationStatus } = req.query;
  const query = {};
  if (role) query.role = role;
  if (accountStatus) query.accountStatus = accountStatus;
  if (verificationStatus) query.verificationStatus = verificationStatus;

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
  const { verificationStatus } = req.query;
  const query = {};
  if (verificationStatus) query.verificationStatus = verificationStatus;

  const { page, limit, skip } = getPagination(req.query);
  const [restaurants, total] = await Promise.all([
    Restaurant.find(query)
      .populate('userId', 'name email phone accountStatus isVerified verificationStatus')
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

export const getNgos = asyncHandler(async (req, res) => {
  const { verificationStatus } = req.query;
  const query = { role: 'ngo' };
  if (verificationStatus) query.verificationStatus = verificationStatus;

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

  user.isVerified = true;
  user.verificationStatus = 'verified';
  user.verificationNotes = notes;
  await user.save();

  if (restaurant) {
    restaurant.verificationStatus = 'verified';
    restaurant.verificationNotes = notes;
    await restaurant.save();
  }

  await createNotification({
    userId: user._id,
    title: 'Account Verified',
    message: 'Congratulations! Your SurplusGuard account has been verified by an administrator.',
    type: 'verification_approved',
    relatedId: restaurant ? restaurant._id : user._id,
    relatedModel: restaurant ? 'Restaurant' : 'User',
    emailTo: user.email,
    sendEmail: true,
  });

  return sendSuccess(res, 200, 'Account verification approved', {
    user: user.toJSON(),
    restaurant,
  });
});

export const rejectVerification = asyncHandler(async (req, res) => {
  const { user, restaurant } = await resolveVerificationTarget(req.params.id);
  const notes = req.body?.reason || req.body?.notes || 'Verification rejected by administrator';

  user.isVerified = false;
  user.verificationStatus = 'rejected';
  user.verificationNotes = notes;
  await user.save();

  if (restaurant) {
    restaurant.verificationStatus = 'rejected';
    restaurant.verificationNotes = notes;
    await restaurant.save();
  }

  await createNotification({
    userId: user._id,
    title: 'Account Verification Rejected',
    message: `Your SurplusGuard verification was rejected. Reason: ${notes}`,
    type: 'verification_rejected',
    relatedId: restaurant ? restaurant._id : user._id,
    relatedModel: restaurant ? 'Restaurant' : 'User',
    emailTo: user.email,
    sendEmail: true,
  });

  return sendSuccess(res, 200, 'Account verification rejected', {
    user: user.toJSON(),
    restaurant,
  });
});

export const getListings = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const { status, listingType } = req.query;
  const query = {};
  if (status) query.status = status;
  if (listingType) query.listingType = listingType;

  const { page, limit, skip } = getPagination(req.query);
  const [listings, total] = await Promise.all([
    FoodListing.find(query)
      .populate('restaurantId', 'restaurantName verificationStatus')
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
  await listing.save();

  const restaurant = await Restaurant.findById(listing.restaurantId);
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
      .populate('ngoId', 'name email ngoDetails')
      .populate('restaurantId', 'restaurantName')
      .populate('foodListingId', 'foodName quantityUnit')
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
  if (['resolved', 'dismissed'].includes(status)) {
    complaint.resolvedAt = new Date();
  }
  await complaint.save();

  if (issueRefund && complaint.relatedOrderId) {
    await Order.findByIdAndUpdate(complaint.relatedOrderId, {
      paymentStatus: 'refunded',
    });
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
  const [orderSummary, donationSummary, completedFoodByUnit, listingAgg, savingsAgg] =
    await Promise.all([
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
  });
});
