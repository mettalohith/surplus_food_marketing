import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import User from '../models/User.js';
import { deleteImage, parseUploadedImagePayload, uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, escapeRegex, sendSuccess } from '../utils/apiResponse.js';
import { processListingExpirations } from '../utils/notificationHelper.js';
import { getAllowedNgoStatuses, getAllowedRestaurantStatuses, isRestaurantAllowedInActiveMode } from '../utils/demoMode.js';
import { recordActivity } from '../services/activityService.js';

const parseArrayField = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v).trim()).filter(Boolean);
    } catch {
      return val
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    }
  }
  return [];
};

const parseDeclaration = (val) => {
  let obj = val;
  if (typeof val === 'string') {
    obj = JSON.parse(val);
  }
  return {
    declaredByRestaurant: Boolean(obj?.declaredByRestaurant),
    declarationText:
      obj?.declarationText ||
      'Restaurant confirms food was hygienically prepared, stored safely, and fit for consumption within the pickup window.',
    declaredAt: new Date(),
  };
};

/**
 * Build public discovery filter guaranteeing only available, non-expired listings
 * from verified restaurants are returned.
 */
const buildPublicDiscoveryFilter = async (queryParams) => {
  const verifiedRestaurantIds = await Restaurant.find({
    verificationStatus: { $in: getAllowedRestaurantStatuses() },
  }).distinct('_id');

  const now = new Date();
  const filter = {
    restaurantId: { $in: verifiedRestaurantIds },
    status: { $in: ['available', 'partially_reserved'] },
    quantityAvailable: { $gt: 0 },
    pickupDeadline: { $gt: now },
  };

  const {
    search,
    q,
    category,
    listingType,
    minPrice,
    maxPrice,
    lng,
    lat,
    maxDistanceKm,
    deadlineBefore,
    deadlineAfter,
  } = queryParams;

  const searchTerm = search || q;
  if (searchTerm) {
    const safePattern = escapeRegex(String(searchTerm).trim());
    if (safePattern) {
      filter.$or = [
        { foodName: { $regex: safePattern, $options: 'i' } },
        { description: { $regex: safePattern, $options: 'i' } },
      ];
    }
  }

  if (category) {
    const cats = String(category)
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean);
    filter.category = cats.length > 1 ? { $in: cats } : cats[0];
  }

  if (queryParams.minQuantity) {
    filter.quantityAvailable = {
      ...filter.quantityAvailable,
      $gte: Number(queryParams.minQuantity),
    };
  }

  if (queryParams.pickupDeliveryOption) {
    filter.pickupDeliveryOption = queryParams.pickupDeliveryOption;
  }

  if (queryParams.isMysteryBox === 'true') {
    filter.isMysteryBox = true;
  }

  if (listingType) {
    filter.listingType = listingType;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.discountedPrice = {};
    if (minPrice !== undefined) filter.discountedPrice.$gte = Number(minPrice);
    if (maxPrice !== undefined) filter.discountedPrice.$lte = Number(maxPrice);
  }

  if (deadlineBefore || deadlineAfter) {
    filter.pickupDeadline = { $gt: now };
    if (deadlineBefore) {
      filter.pickupDeadline.$lte = new Date(deadlineBefore);
    }
    if (deadlineAfter && new Date(deadlineAfter) > now) {
      filter.pickupDeadline.$gte = new Date(deadlineAfter);
    }
  }

  if (lng !== undefined && lat !== undefined) {
    const radiusKm = Math.max(0.5, Number(maxDistanceKm) || 10);
    filter.location = {
      $geoWithin: {
        $centerSphere: [[Number(lng), Number(lat)], radiusKm / 6378.1],
      },
    };
  }

  return filter;
};

const runDiscoveryQuery = async (req, forcedListingType = null) => {
  await processListingExpirations();

  const params = { ...req.query };
  if (forcedListingType) {
    params.listingType = forcedListingType;
  }

  const filter = await buildPublicDiscoveryFilter(params);
  const pageNum = Math.max(1, Number(req.query.page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  let sortOption = { createdAt: -1 };
  if (req.query.sort === 'lowest_price') {
    sortOption = { discountedPrice: 1, createdAt: -1 };
  }

  const [listings, total] = await Promise.all([
    FoodListing.find(filter)
      .populate('restaurantId', 'restaurantName restaurantType address phone rating profileImage location')
      .sort(sortOption)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    FoodListing.countDocuments(filter),
  ]);

  return {
    listings,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  };
};

export const createFoodListing = asyncHandler(async (req, res) => {
  const {
    foodName,
    description,
    category,
    listingType,
    originalPrice,
    discountedPrice,
    quantityAvailable,
    quantityUnit,
    preparationDateTime,
    preparedAt,
    pickupStartTime,
    availableFrom,
    pickupDeadline,
    expiresAt,
    bestBefore,
    storageInstructions,
    ingredients,
    allergens,
    foodSafetyDeclaration,
    intendedRecipientType,
    pickupDeliveryOption,
    isMysteryBox,
    estimatedContents,
  } = req.body;

  const prepDate = new Date(preparedAt || preparationDateTime);
  const startDate = new Date(availableFrom || pickupStartTime);
  const deadlineDate = new Date(expiresAt || pickupDeadline);
  const bestBeforeDate = bestBefore ? new Date(bestBefore) : deadlineDate;
  const serverNow = new Date();

  if (prepDate.getTime() > serverNow.getTime() + 60000) {
    throw new AppError('Preparation time cannot be in the future.', 400);
  }
  if (deadlineDate.getTime() <= serverNow.getTime()) {
    throw new AppError('pickupDeadline must be in the future when publishing.', 400);
  }
  if (startDate.getTime() >= deadlineDate.getTime()) {
    throw new AppError('pickupStartTime must be earlier than pickupDeadline.', 400);
  }

  const declaration = parseDeclaration(foodSafetyDeclaration);
  if (declaration.declaredByRestaurant !== true) {
    throw new AppError(
      'Restaurant must explicitly confirm the food safety declaration before publishing.',
      400
    );
  }

  let foodImageUrl = '';
  let foodImageMetadata;
  if (req.file) {
    const uploaded = await uploadImage(req.file, 'surplusguard/food');
    if (uploaded) {
      foodImageUrl = uploaded.url;
      foodImageMetadata = uploaded;
    }
  } else if (req.body.foodImage) {
    const parsedMeta = parseUploadedImagePayload(req.body.foodImage, req.body.foodImageMetadata);
    if (parsedMeta) {
      foodImageUrl = parsedMeta.url;
      foodImageMetadata = parsedMeta;
    }
  }

  const finalOriginalPrice = listingType === 'donation' ? 0 : Number(originalPrice);
  const finalDiscountedPrice = listingType === 'donation' ? 0 : Number(discountedPrice);

  const listing = await FoodListing.create({
    restaurantId: req.restaurant._id,
    foodName,
    description,
    foodImage: foodImageUrl,
    ...(foodImageMetadata ? { foodImageMetadata } : {}),
    category,
    listingType,
    originalPrice: finalOriginalPrice,
    discountedPrice: finalDiscountedPrice,
    quantityAvailable: Number(quantityAvailable),
    quantityUnit: quantityUnit || 'portions',
    preparationDateTime: prepDate,
    preparedAt: prepDate,
    listedAt: serverNow,
    publishedAt: serverNow,
    pickupStartTime: startDate,
    availableFrom: startDate,
    pickupDeadline: deadlineDate,
    expiresAt: deadlineDate,
    bestBefore: bestBeforeDate,
    lastUpdatedAt: serverNow,
    storageInstructions,
    ingredients: parseArrayField(ingredients),
    allergens: parseArrayField(allergens),
    foodSafetyDeclaration: declaration,
    intendedRecipientType: intendedRecipientType || 'All Verified NGOs & Shelters',
    pickupDeliveryOption: pickupDeliveryOption || 'ngo_pickup',
    isMysteryBox: isMysteryBox === true || isMysteryBox === 'true',
    estimatedContents: parseArrayField(estimatedContents),
    location: req.restaurant.location,
    status: 'available',
    auditHistory: [
      {
        action: 'created',
        actorId: req.user._id,
        actorRole: req.user.role,
        summary: `Listing published (${listingType}, ${Number(quantityAvailable)} ${quantityUnit || 'portions'})`,
        timestamp: serverNow,
      },
    ],
  });

  await recordActivity({
    entityType: 'food',
    entityId: listing._id,
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'food.published',
    description: `Published ${listing.listingType} listing "${listing.foodName}" (${listing.quantityAvailable} ${listing.quantityUnit})`,
    newStatus: listing.status,
  });

  return sendSuccess(res, 201, 'Food listing created successfully', { listing });
});

export const getFoodListings = asyncHandler(async (req, res) => {
  const result = await runDiscoveryQuery(req);
  return sendSuccess(res, 200, 'Food listings retrieved successfully', result);
});

export const getNearbyFood = asyncHandler(async (req, res) => {
  const { lng, lat } = req.query;
  if (lng === undefined || lat === undefined) {
    throw new AppError('lng and lat query parameters are required for nearby discovery.', 400);
  }
  const result = await runDiscoveryQuery(req);
  return sendSuccess(res, 200, 'Nearby food listings retrieved successfully', result);
});

export const getDiscountedFood = asyncHandler(async (req, res) => {
  const result = await runDiscoveryQuery(req, 'discounted');
  return sendSuccess(res, 200, 'Discounted food listings retrieved successfully', result);
});

export const getDonationFood = asyncHandler(async (req, res) => {
  const result = await runDiscoveryQuery(req, 'donation');
  return sendSuccess(res, 200, 'Donation food listings retrieved successfully', result);
});

export const getMyFoodListings = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found.', 404);
  }

  const listings = await FoodListing.find({ restaurantId: restaurant._id }).sort({ createdAt: -1 });
  return sendSuccess(res, 200, 'Your food listings retrieved successfully', { listings });
});

export const getFoodListingById = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const listing = await FoodListing.findById(req.params.id).populate(
    'restaurantId',
    'userId restaurantName restaurantType address phone openingHours rating verificationStatus profileImage location'
  );

  if (!listing) {
    throw new AppError('Food listing not found', 404);
  }

  const isOwner =
    req.user && listing.restaurantId?.userId && listing.restaurantId.userId.equals(req.user._id);
  const isAdmin = req.user?.role === 'admin';

  if (!isOwner && !isAdmin) {
    if (
      !isRestaurantAllowedInActiveMode(listing.restaurantId?.verificationStatus) ||
      listing.status === 'removed' ||
      listing.status === 'expired' ||
      listing.pickupDeadline <= new Date()
    ) {
      throw new AppError('Food listing is no longer available.', 404);
    }
  }

  return sendSuccess(res, 200, 'Food listing retrieved successfully', { listing });
});

export const updateFoodListing = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const listing = await FoodListing.findById(req.params.id);
  if (!listing) {
    throw new AppError('Food listing not found', 404);
  }

  if (!listing.restaurantId.equals(req.restaurant._id)) {
    throw new AppError('You are not authorized to modify this listing.', 403);
  }

  if (
    listing.status === 'expired' ||
    listing.status === 'removed' ||
    listing.status === 'completed' ||
    listing.status === 'suspended'
  ) {
    throw new AppError(`Cannot update a listing that is currently ${listing.status}.`, 400);
  }

  if (req.body.preparationDateTime !== undefined) {
    const incomingPrep = new Date(req.body.preparationDateTime);
    if (
      Number.isNaN(incomingPrep.getTime()) ||
      Math.abs(incomingPrep.getTime() - listing.preparationDateTime.getTime()) > 1000
    ) {
      throw new AppError(
        'Preparation date/time is self-declared at publishing and cannot be modified afterward.',
        400
      );
    }
  }

  const changedFields = {};
  const {
    foodName,
    description,
    category,
    originalPrice,
    discountedPrice,
    quantityAvailable,
    quantityUnit,
    storageInstructions,
    ingredients,
    allergens,
    pickupDeadline,
  } = req.body;

  if (foodName !== undefined && foodName !== listing.foodName) {
    changedFields.foodName = { from: listing.foodName, to: foodName };
    listing.foodName = foodName;
  }
  if (description !== undefined && description !== listing.description) {
    changedFields.description = 'updated';
    listing.description = description;
  }
  if (category !== undefined && category !== listing.category) {
    changedFields.category = { from: listing.category, to: category };
    listing.category = category;
  }
  if (quantityUnit !== undefined && quantityUnit !== listing.quantityUnit) {
    changedFields.quantityUnit = { from: listing.quantityUnit, to: quantityUnit };
    listing.quantityUnit = quantityUnit;
  }
  if (storageInstructions !== undefined && storageInstructions !== listing.storageInstructions) {
    changedFields.storageInstructions = 'updated';
    listing.storageInstructions = storageInstructions;
  }
  if (ingredients !== undefined) {
    listing.ingredients = parseArrayField(ingredients);
    changedFields.ingredients = 'updated';
  }
  if (allergens !== undefined) {
    listing.allergens = parseArrayField(allergens);
    changedFields.allergens = 'updated';
  }

  // Never allow extending pickupDeadline past original safe-use window or into the past
  if (pickupDeadline !== undefined) {
    const newDeadline = new Date(pickupDeadline);
    if (newDeadline.getTime() <= Date.now()) {
      throw new AppError('pickupDeadline must be in the future.', 400);
    }
    if (newDeadline.getTime() > listing.pickupDeadline.getTime()) {
      throw new AppError('Pickup deadline cannot be extended automatically.', 400);
    }
    if (Math.abs(newDeadline.getTime() - listing.pickupDeadline.getTime()) > 1000) {
      changedFields.pickupDeadline = { from: listing.pickupDeadline, to: newDeadline };
      listing.pickupDeadline = newDeadline;
    }
  }

  if (listing.listingType === 'discounted') {
    if (originalPrice !== undefined && Number(originalPrice) !== listing.originalPrice) {
      changedFields.originalPrice = { from: listing.originalPrice, to: Number(originalPrice) };
      listing.originalPrice = Number(originalPrice);
    }
    if (discountedPrice !== undefined && Number(discountedPrice) !== listing.discountedPrice) {
      changedFields.discountedPrice = { from: listing.discountedPrice, to: Number(discountedPrice) };
      listing.discountedPrice = Number(discountedPrice);
    }
    if (!(listing.originalPrice > 0)) {
      throw new AppError('originalPrice must be greater than 0 for discounted listings.', 400);
    }
    if (listing.discountedPrice >= listing.originalPrice) {
      throw new AppError('discountedPrice must be less than originalPrice.', 400);
    }
  } else {
    listing.originalPrice = 0;
    listing.discountedPrice = 0;
  }

  if (quantityAvailable !== undefined && Number(quantityAvailable) !== listing.quantityAvailable) {
    changedFields.quantityAvailable = { from: listing.quantityAvailable, to: Number(quantityAvailable) };
    listing.quantityAvailable = Number(quantityAvailable);
  }

  if (req.body.status === 'paused') {
    listing.status = 'paused';
    changedFields.status = 'paused';
  } else if (req.body.status === 'available' && listing.status === 'paused') {
    listing.status = 'available';
    changedFields.status = 'available';
  }

  if (req.file) {
    const previousPublicId = listing.foodImageMetadata?.publicId;
    const uploaded = await uploadImage(req.file, 'surplusguard/food');
    if (uploaded) {
      listing.foodImage = uploaded.url;
      listing.foodImageMetadata = uploaded;
      changedFields.foodImage = 'updated';
      if (previousPublicId) {
        await deleteImage(previousPublicId);
      }
    }
  } else if (req.body.foodImage && req.body.foodImage !== listing.foodImage) {
    const previousPublicId = listing.foodImageMetadata?.publicId;
    const parsedMeta = parseUploadedImagePayload(req.body.foodImage, req.body.foodImageMetadata);
    if (parsedMeta) {
      listing.foodImage = parsedMeta.url;
      listing.foodImageMetadata = parsedMeta;
      changedFields.foodImage = 'updated';
      if (previousPublicId && previousPublicId !== parsedMeta.publicId) {
        await deleteImage(previousPublicId);
      }
    }
  }

  listing.syncStatus();
  listing.auditHistory = listing.auditHistory || [];
  listing.auditHistory.push({
    action: 'updated',
    actorId: req.user._id,
    actorRole: req.user.role,
    summary: Object.keys(changedFields).length
      ? `Updated fields: ${Object.keys(changedFields).join(', ')}`
      : 'Listing saved',
    changes: changedFields,
    timestamp: new Date(),
  });
  listing.lastUpdatedAt = new Date();
  await listing.save();

  await recordActivity({
    entityType: 'food',
    entityId: listing._id,
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'food.updated',
    description: `Updated listing "${listing.foodName}"`,
    newStatus: listing.status,
  });

  return sendSuccess(res, 200, 'Food listing updated successfully', { listing });
});

export const deleteFoodListing = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found.', 404);
  }

  const listing = await FoodListing.findById(req.params.id);
  if (!listing) {
    throw new AppError('Food listing not found', 404);
  }

  if (!listing.restaurantId.equals(restaurant._id)) {
    throw new AppError('You are not authorized to delete this listing.', 403);
  }

  const prevListingStatus = listing.status;
  listing.status = 'removed';
  listing.quantityAvailable = 0;
  listing.removedReason = req.body?.reason || 'Removed by restaurant';
  listing.lastUpdatedAt = new Date();
  if (listing.foodImageMetadata?.publicId) {
    await deleteImage(listing.foodImageMetadata.publicId);
  }
  listing.auditHistory = listing.auditHistory || [];
  listing.auditHistory.push({
    action: 'closed',
    actorId: req.user._id,
    actorRole: req.user.role,
    summary: listing.removedReason,
    timestamp: new Date(),
  });
  await listing.save();

  await recordActivity({
    entityType: 'food',
    entityId: listing._id,
    actorId: req.user._id,
    actorRole: req.user.role,
    action: 'food.removed',
    description: `Removed listing "${listing.foodName}": ${listing.removedReason}`,
    previousStatus: prevListingStatus,
    newStatus: 'removed',
  });

  return sendSuccess(res, 200, 'Food listing removed successfully', { listing });
});

export const togglePauseFoodListing = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const listing = await FoodListing.findById(req.params.id);
  if (!listing) {
    throw new AppError('Food listing not found', 404);
  }
  if (!listing.restaurantId.equals(req.restaurant._id)) {
    throw new AppError('You are not authorized to modify this listing.', 403);
  }
  if (['expired', 'removed', 'completed', 'suspended'].includes(listing.status)) {
    throw new AppError(`Cannot pause or resume a listing that is ${listing.status}.`, 400);
  }

  const prevStatus = listing.status;
  if (listing.status === 'paused') {
    listing.status = 'available';
    listing.syncStatus();
  } else {
    listing.status = 'paused';
  }

  listing.auditHistory = listing.auditHistory || [];
  listing.auditHistory.push({
    action: prevStatus === 'paused' ? 'resumed' : 'paused',
    actorId: req.user._id,
    actorRole: req.user.role,
    summary: prevStatus === 'paused' ? 'Listing resumed' : 'Listing paused by restaurant',
    timestamp: new Date(),
  });

  listing.lastUpdatedAt = new Date();
  await listing.save();
  await recordActivity({
    entityType: 'food',
    entityId: listing._id,
    actorId: req.user._id,
    actorRole: req.user.role,
    action: listing.status === 'paused' ? 'food.paused' : 'food.resumed',
    description: `${listing.status === 'paused' ? 'Paused' : 'Resumed'} listing "${listing.foodName}"`,
    previousStatus: prevStatus,
    newStatus: listing.status,
  });
  return sendSuccess(
    res,
    200,
    listing.status === 'paused' ? 'Food listing paused' : 'Food listing resumed',
    { listing }
  );
});

/**
 * Public real-time impact statistics aggregated strictly from completed MongoDB records.
 */
export const getPublicImpact = asyncHandler(async (_req, res) => {
  await processListingExpirations();

  const [orderSummary, donationSummary, verifiedRestaurants, verifiedNgos, activeListings, savingsAgg] =
    await Promise.all([
      Order.aggregate([
        { $match: { orderStatus: 'completed' } },
        {
          $group: {
            _id: null,
            completedOrdersCount: { $sum: 1 },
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
      Restaurant.countDocuments({ verificationStatus: { $in: getAllowedRestaurantStatuses() } }),
      User.countDocuments({
        role: 'ngo',
        verificationStatus: { $in: getAllowedNgoStatuses() },
        isVerified: true,
      }),
      FoodListing.countDocuments({
        status: { $in: ['available', 'partially_reserved'] },
        quantityAvailable: { $gt: 0 },
        pickupDeadline: { $gt: new Date() },
      }),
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

  const ordersStats = orderSummary[0] || { completedOrdersCount: 0, totalItemsSold: 0 };
  const donationsStats = donationSummary[0] || {
    completedDonationsCount: 0,
    totalDonatedUnits: 0,
    totalBeneficiariesServed: 0,
  };

  return sendSuccess(res, 200, 'Public platform impact metrics retrieved from MongoDB', {
    mealsRescuedCount: (ordersStats.totalItemsSold || 0) + (donationsStats.totalDonatedUnits || 0),
    completedOrdersCount: ordersStats.completedOrdersCount || 0,
    completedDonationsCount: donationsStats.completedDonationsCount || 0,
    beneficiariesServed: donationsStats.totalBeneficiariesServed || 0,
    customerSavings: Number((savingsAgg[0]?.customerSavings || 0).toFixed(2)),
    verifiedRestaurants,
    verifiedNgos,
    activeListings,
  });
});
