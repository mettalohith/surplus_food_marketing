import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import { deleteImage, parseUploadedImagePayload, uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, escapeRegex, sendSuccess } from '../utils/apiResponse.js';
import { parseLocation } from './authController.js';
import { processListingExpirations } from '../utils/notificationHelper.js';
import {
  getAllowedRestaurantStatuses,
  isDemoModeEnabled,
  isRestaurantAllowedInActiveMode,
} from '../utils/demoMode.js';

export const getRestaurants = asyncHandler(async (req, res) => {
  const { search, restaurantType, page = 1, limit = 10 } = req.query;

  const query = { verificationStatus: { $in: getAllowedRestaurantStatuses() } };
  if (restaurantType) {
    query.restaurantType = restaurantType;
  }
  if (search) {
    const safePattern = escapeRegex(String(search).trim());
    if (safePattern) {
      query.restaurantName = { $regex: safePattern, $options: 'i' };
    }
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 10));

  const [restaurants, total] = await Promise.all([
    Restaurant.find(query)
      .sort({ rating: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Restaurant.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Restaurants retrieved successfully', {
    restaurants,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const getRestaurantById = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) {
    throw new AppError('Restaurant not found', 404);
  }

  if (!isRestaurantAllowedInActiveMode(restaurant.verificationStatus)) {
    throw new AppError('Restaurant is not verified', 404);
  }

  const activeListings = await FoodListing.find({
    restaurantId: restaurant._id,
    status: { $in: ['available', 'partially_reserved'] },
    quantityAvailable: { $gt: 0 },
    pickupDeadline: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Restaurant retrieved successfully', {
    restaurant,
    activeListings,
  });
});

export const getRestaurantDashboard = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found', 404);
  }

  const [
    totalListings,
    activeListings,
    pendingOrders,
    totalDiscountedOrders,
    completedOrders,
    pendingDonations,
    donationsCompleted,
    listingPerformance,
  ] = await Promise.all([
    FoodListing.countDocuments({ restaurantId: restaurant._id, status: { $ne: 'removed' } }),
    FoodListing.countDocuments({
      restaurantId: restaurant._id,
      status: { $in: ['available', 'partially_reserved'] },
      quantityAvailable: { $gt: 0 },
      pickupDeadline: { $gt: new Date() },
    }),
    Order.countDocuments({
      restaurantId: restaurant._id,
      orderStatus: { $in: ['pending', 'confirmed', 'ready_for_pickup'] },
    }),
    Order.countDocuments({ restaurantId: restaurant._id }),
    Order.find({ restaurantId: restaurant._id, orderStatus: 'completed' }).select('totalAmount'),
    DonationRequest.countDocuments({
      restaurantId: restaurant._id,
      status: { $in: ['pending', 'accepted', 'ready_for_pickup'] },
    }),
    DonationRequest.countDocuments({ restaurantId: restaurant._id, status: 'completed' }),
    FoodListing.find({ restaurantId: restaurant._id })
      .sort({ quantityCompleted: -1, createdAt: -1 })
      .limit(5)
      .select('foodName listingType quantityAvailable quantityReserved quantityCompleted status'),
  ]);

  const revenueRecovered = completedOrders.reduce((sum, ord) => sum + (ord.totalAmount || 0), 0);

  return sendSuccess(res, 200, 'Restaurant dashboard statistics retrieved', {
    totalListings,
    activeListings,
    pendingOrders,
    totalDiscountedOrders,
    completedSales: completedOrders.length,
    pendingDonations,
    donationsCompleted,
    listingPerformance,
    revenueRecovered: Number(revenueRecovered.toFixed(2)),
    verificationStatus: restaurant.verificationStatus,
    demoMode: isDemoModeEnabled(),
  });
});

export const updateRestaurantProfile = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found', 404);
  }

  const {
    restaurantName,
    description,
    restaurantType,
    ownerName,
    address,
    location,
    phone,
    openingHours,
  } = req.body;

  if (restaurantName !== undefined) restaurant.restaurantName = restaurantName;
  if (description !== undefined) restaurant.description = description;
  if (restaurantType !== undefined) restaurant.restaurantType = restaurantType;
  if (ownerName !== undefined) restaurant.ownerName = ownerName;
  if (address !== undefined) restaurant.address = address;
  if (location !== undefined) restaurant.location = parseLocation(location);
  if (phone !== undefined) restaurant.phone = phone;
  if (openingHours !== undefined) restaurant.openingHours = openingHours;

  if (req.file) {
    const previousPublicId = restaurant.profileImageMetadata?.publicId;
    const uploaded = await uploadImage(req.file, 'restaurants');
    if (uploaded) {
      restaurant.profileImage = uploaded.url;
      restaurant.profileImageMetadata = uploaded;
      if (previousPublicId) {
        await deleteImage(previousPublicId);
      }
    }
  } else if (req.body.profileImage && req.body.profileImage !== restaurant.profileImage) {
    const previousPublicId = restaurant.profileImageMetadata?.publicId;
    const parsedMeta = parseUploadedImagePayload(req.body.profileImage, req.body.profileImageMetadata);
    if (parsedMeta) {
      restaurant.profileImage = parsedMeta.url;
      restaurant.profileImageMetadata = parsedMeta;
      if (previousPublicId && previousPublicId !== parsedMeta.publicId) {
        await deleteImage(previousPublicId);
      }
    }
  }

  await restaurant.save();

  return sendSuccess(res, 200, 'Restaurant profile updated successfully', {
    restaurant,
  });
});

export const getRestaurantListings = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found', 404);
  }

  const { status, listingType, page = 1, limit = 20 } = req.query;
  const query = { restaurantId: restaurant._id };
  if (status) query.status = status;
  if (listingType) query.listingType = listingType;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

  const [listings, total] = await Promise.all([
    FoodListing.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    FoodListing.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Restaurant listings retrieved successfully', {
    listings,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});
