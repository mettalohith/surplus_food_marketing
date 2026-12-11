import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import FoodListing from '../models/FoodListing.js';
import { uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { parseLocation } from './authController.js';
import { processListingExpirations } from '../utils/notificationHelper.js';

export const getProfile = asyncHandler(async (req, res) => {
  let restaurant = null;
  if (req.user.role === 'restaurant') {
    restaurant = await Restaurant.findOne({ userId: req.user._id });
  }

  return sendSuccess(res, 200, 'Profile retrieved successfully', {
    user: req.user.toJSON(),
    restaurant,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, address, location, organizationName, organizationType, contactPerson } =
    req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (address !== undefined) user.address = address;
  if (location !== undefined) user.location = parseLocation(location);

  if (user.role === 'ngo') {
    user.ngoDetails = user.ngoDetails || {};
    if (organizationName !== undefined) user.ngoDetails.organizationName = organizationName;
    if (organizationType !== undefined) user.ngoDetails.organizationType = organizationType;
    if (contactPerson !== undefined) user.ngoDetails.contactPerson = contactPerson;
  }

  if (req.file) {
    const uploaded = await uploadImage(req.file, 'profiles');
    if (uploaded) {
      user.profileImage = uploaded.url;
    }
  }

  await user.save();

  return sendSuccess(res, 200, 'Profile updated successfully', {
    user: user.toJSON(),
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400);
  }

  user.password = newPassword;
  await user.save();

  return sendSuccess(res, 200, 'Password changed successfully', {});
});

/**
 * Role-aware dashboard statistics for Customer and NGO users.
 */
export const getUserDashboard = asyncHandler(async (req, res) => {
  if (req.user.role === 'customer') {
    const [activeOrders, completedOrders] = await Promise.all([
      Order.countDocuments({
        customerId: req.user._id,
        orderStatus: { $in: ['pending', 'confirmed', 'ready_for_pickup'] },
      }),
      Order.find({
        customerId: req.user._id,
        orderStatus: 'completed',
      }).select('items totalAmount'),
    ]);

    let moneySaved = 0;
    for (const order of completedOrders) {
      for (const item of order.items) {
        const original = item.originalUnitPrice || item.unitPrice;
        moneySaved += Math.max(0, original - item.unitPrice) * item.quantity;
      }
    }

    return sendSuccess(res, 200, 'Customer dashboard retrieved', {
      activeOrders,
      completedPurchases: completedOrders.length,
      moneySaved: Number(moneySaved.toFixed(2)),
    });
  }

  if (req.user.role === 'ngo') {
    await processListingExpirations();
    const verifiedRestaurantIds = await Restaurant.find({ verificationStatus: 'verified' }).distinct(
      '_id'
    );

    const coords = req.user.location?.coordinates || [80.648, 16.5062];
    const [availableDonationsNearby, pendingRequests, completedDonations] = await Promise.all([
      FoodListing.countDocuments({
        listingType: 'donation',
        status: { $in: ['available', 'partially_reserved'] },
        quantityAvailable: { $gt: 0 },
        pickupDeadline: { $gt: new Date() },
        restaurantId: { $in: verifiedRestaurantIds },
        location: {
          $geoWithin: {
            $centerSphere: [coords, 25 / 6378.1], // within 25km
          },
        },
      }),
      DonationRequest.countDocuments({
        ngoId: req.user._id,
        status: { $in: ['pending', 'accepted', 'ready_for_pickup'] },
      }),
      DonationRequest.find({
        ngoId: req.user._id,
        status: 'completed',
      }).select('numberOfBeneficiaries requestedQuantity'),
    ]);

    const beneficiariesServed = completedDonations.reduce(
      (sum, d) => sum + (d.numberOfBeneficiaries || 0),
      0
    );

    return sendSuccess(res, 200, 'NGO dashboard retrieved', {
      availableDonationsNearby,
      pendingRequests,
      completedCollections: completedDonations.length,
      beneficiariesServed,
    });
  }

  return sendSuccess(res, 200, 'User dashboard retrieved', {
    role: req.user.role,
  });
});
