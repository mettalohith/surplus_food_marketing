import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import { uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { processListingExpirations } from '../utils/notificationHelper.js';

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
    verificationStatus: 'verified',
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
    filter.$or = [
      { foodName: { $regex: searchTerm, $options: 'i' } },
      { description: { $regex: searchTerm, $options: 'i' } },
    ];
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
    pickupStartTime,
    pickupDeadline,
    storageInstructions,
    ingredients,
    allergens,
    foodSafetyDeclaration,
    intendedRecipientType,
    pickupDeliveryOption,
    isMysteryBox,
    estimatedContents,
  } = req.body;

  const prepDate = new Date(preparationDateTime);
  const startDate = new Date(pickupStartTime);
  const deadlineDate = new Date(pickupDeadline);

  if (deadlineDate.getTime() <= Date.now()) {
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

  let foodImageUrl = req.body.foodImage || '';
  if (req.file) {
    const uploaded = await uploadImage(req.file, 'food');
    if (uploaded) {
      foodImageUrl = uploaded.url;
    }
  }

  const finalOriginalPrice = listingType === 'donation' ? 0 : Number(originalPrice);
  const finalDiscountedPrice = listingType === 'donation' ? 0 : Number(discountedPrice);

  const listing = await FoodListing.create({
    restaurantId: req.restaurant._id,
    foodName,
    description,
    foodImage: foodImageUrl,
    category,
    listingType,
    originalPrice: finalOriginalPrice,
    discountedPrice: finalDiscountedPrice,
    quantityAvailable: Number(quantityAvailable),
    quantityUnit: quantityUnit || 'portions',
    preparationDateTime: prepDate,
    pickupStartTime: startDate,
    pickupDeadline: deadlineDate,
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
      listing.restaurantId?.verificationStatus !== 'verified' ||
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

  if (listing.status === 'expired' || listing.status === 'removed' || listing.status === 'completed') {
    throw new AppError(`Cannot update a listing that is already ${listing.status}.`, 400);
  }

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

  if (foodName !== undefined) listing.foodName = foodName;
  if (description !== undefined) listing.description = description;
  if (category !== undefined) listing.category = category;
  if (quantityUnit !== undefined) listing.quantityUnit = quantityUnit;
  if (storageInstructions !== undefined) listing.storageInstructions = storageInstructions;
  if (ingredients !== undefined) listing.ingredients = parseArrayField(ingredients);
  if (allergens !== undefined) listing.allergens = parseArrayField(allergens);

  // Never allow extending pickupDeadline past original safe-use window or into the past
  if (pickupDeadline !== undefined) {
    const newDeadline = new Date(pickupDeadline);
    if (newDeadline.getTime() <= Date.now()) {
      throw new AppError('pickupDeadline must be in the future.', 400);
    }
    if (newDeadline.getTime() > listing.pickupDeadline.getTime()) {
      throw new AppError('Pickup deadline cannot be extended automatically.', 400);
    }
    listing.pickupDeadline = newDeadline;
  }

  if (listing.listingType === 'discounted') {
    if (originalPrice !== undefined) listing.originalPrice = Number(originalPrice);
    if (discountedPrice !== undefined) listing.discountedPrice = Number(discountedPrice);
    if (listing.discountedPrice >= listing.originalPrice) {
      throw new AppError('discountedPrice must be less than originalPrice.', 400);
    }
  } else {
    listing.originalPrice = 0;
    listing.discountedPrice = 0;
  }

  if (quantityAvailable !== undefined) {
    listing.quantityAvailable = Number(quantityAvailable);
  }

  if (req.body.status === 'paused') {
    listing.status = 'paused';
  } else if (req.body.status === 'available' && listing.status === 'paused') {
    listing.status = 'available';
  }

  if (req.file) {
    const uploaded = await uploadImage(req.file, 'food');
    if (uploaded) {
      listing.foodImage = uploaded.url;
    }
  }

  listing.syncStatus();
  await listing.save();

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

  listing.status = 'removed';
  listing.quantityAvailable = 0;
  listing.removedReason = req.body?.reason || 'Removed by restaurant';
  await listing.save();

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
  if (['expired', 'removed', 'completed'].includes(listing.status)) {
    throw new AppError(`Cannot pause or resume a listing that is ${listing.status}.`, 400);
  }

  if (listing.status === 'paused') {
    listing.status = 'available';
    listing.syncStatus();
  } else {
    listing.status = 'paused';
  }

  await listing.save();
  return sendSuccess(
    res,
    200,
    listing.status === 'paused' ? 'Food listing paused' : 'Food listing resumed',
    { listing }
  );
});
