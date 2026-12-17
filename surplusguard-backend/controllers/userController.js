import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import FoodListing from '../models/FoodListing.js';
import { deleteImage, parseUploadedImagePayload, uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { generateToken, setTokenCookie } from '../utils/generateToken.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { parseLocation } from './authController.js';
import { processListingExpirations } from '../utils/notificationHelper.js';
import { getAllowedRestaurantStatuses } from '../utils/demoMode.js';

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
    const previousPublicId = user.profileImageMetadata?.publicId;
    const uploaded = await uploadImage(req.file, 'profiles');
    if (uploaded) {
      user.profileImage = uploaded.url;
      user.profileImageMetadata = uploaded;
      if (previousPublicId) {
        await deleteImage(previousPublicId);
      }
    }
  } else if (req.body.profileImage && req.body.profileImage !== user.profileImage) {
    const previousPublicId = user.profileImageMetadata?.publicId;
    const parsedMeta = parseUploadedImagePayload(req.body.profileImage, req.body.profileImageMetadata);
    if (parsedMeta) {
      user.profileImage = parsedMeta.url;
      user.profileImageMetadata = parsedMeta;
      if (previousPublicId && previousPublicId !== parsedMeta.publicId) {
        await deleteImage(previousPublicId);
      }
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
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const refreshedToken = generateToken(user);
  setTokenCookie(res, refreshedToken, req);

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'auth.password_changed',
    entityType: 'User',
    entityId: user._id,
    summary: 'User updated password and rotated session tokenVersion',
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Password changed successfully and previous sessions invalidated', {
    token: refreshedToken,
  });
});

export const uploadNgoVerificationDocument = asyncHandler(async (req, res) => {
  if (req.user.role !== 'ngo') {
    throw new AppError('Only NGO accounts can upload verification documents.', 403);
  }

  const docs = [];
  if (req.file) {
    const uploaded = await uploadImage(req.file, 'ngo-docs');
    if (uploaded?.url) docs.push(uploaded.url);
  }
  if (typeof req.body.documentUrl === 'string' && /^https?:\/\//i.test(req.body.documentUrl.trim())) {
    docs.push(req.body.documentUrl.trim());
  }

  if (docs.length === 0) {
    throw new AppError('Please attach a valid document image or valid URL.', 400);
  }

  const user = await User.findById(req.user._id);
  user.ngoDetails = user.ngoDetails || {};
  user.ngoDetails.documents = [...(user.ngoDetails.documents || []), ...docs].slice(0, 10);
  if (user.verificationStatus === 'pending') {
    user.verificationStatus = 'under_review';
  }
  await user.save();

  await recordAuditLog({
    actorId: user._id,
    actorRole: 'ngo',
    action: 'ngo.document_uploaded',
    entityType: 'User',
    entityId: user._id,
    summary: `NGO uploaded ${docs.length} verification document(s)`,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'NGO verification document uploaded successfully', {
    verificationStatus: user.verificationStatus,
    documents: user.ngoDetails.documents,
  });
});

export const getNgoVerificationStatus = asyncHandler(async (req, res) => {
  if (req.user.role !== 'ngo') {
    throw new AppError('Only NGO accounts can check NGO verification status.', 403);
  }

  return sendSuccess(res, 200, 'NGO verification status retrieved', {
    verificationStatus: req.user.verificationStatus,
    isVerified: req.user.isVerified,
    verificationNotes: req.user.verificationNotes || '',
    documents: req.user.ngoDetails?.documents || [],
  });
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
    const verifiedRestaurantIds = await Restaurant.find({
      verificationStatus: { $in: getAllowedRestaurantStatuses() },
    }).distinct('_id');

    const coords = req.user.location?.coordinates || [80.648, 16.5062];
    const activeDonationMatch = {
      listingType: 'donation',
      status: { $in: ['available', 'partially_reserved'] },
      quantityAvailable: { $gt: 0 },
      pickupDeadline: { $gt: new Date() },
      restaurantId: { $in: verifiedRestaurantIds },
    };

    const [
      availableDonations,
      availableDonationsNearby,
      pendingRequests,
      approvedRequests,
      completedDonations,
    ] = await Promise.all([
      FoodListing.countDocuments(activeDonationMatch),
      FoodListing.countDocuments({
        ...activeDonationMatch,
        location: {
          $geoWithin: {
            $centerSphere: [coords, 25 / 6378.1],
          },
        },
      }),
      DonationRequest.countDocuments({
        ngoId: req.user._id,
        status: 'pending',
      }),
      DonationRequest.countDocuments({
        ngoId: req.user._id,
        status: { $in: ['accepted', 'ready_for_pickup', 'handed_over'] },
      }),
      DonationRequest.find({
        ngoId: req.user._id,
        status: 'completed',
      })
        .populate('foodListingId', 'quantityUnit')
        .select('numberOfBeneficiaries requestedQuantity foodListingId'),
    ]);

    const beneficiariesServed = completedDonations.reduce(
      (sum, d) => sum + (d.numberOfBeneficiaries || 0),
      0
    );
    const totalUnitsCollected = completedDonations.reduce(
      (sum, d) => sum + (d.requestedQuantity || 0),
      0
    );
    const foodRescuedKg = Number(
      completedDonations
        .reduce((kg, d) => {
          const qty = d.requestedQuantity || 0;
          const unit = d.foodListingId?.quantityUnit || 'portions';
          return kg + (unit === 'kg' ? qty : qty * 0.45);
        }, 0)
        .toFixed(1)
    );

    return sendSuccess(res, 200, 'NGO dashboard retrieved', {
      availableDonations,
      availableDonationsNearby,
      pendingRequests,
      approvedRequests,
      completedCollections: completedDonations.length,
      totalUnitsCollected,
      beneficiariesServed,
      foodRescuedKg,
    });
  }

  return sendSuccess(res, 200, 'User dashboard retrieved', {
    role: req.user.role,
  });
});
