import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import Order from '../models/Order.js';
import UserFoodPreference from '../models/UserFoodPreference.js';
import { processListingExpirations } from '../utils/notificationHelper.js';
import { generateText, isLLMConfigured, parseJSONFromLLM } from './aiProviderService.js';
import { getAllowedRestaurantStatuses } from '../utils/demoMode.js';

const NON_VEG_KEYWORDS = [
  'chicken',
  'mutton',
  'lamb',
  'fish',
  'prawn',
  'shrimp',
  'crab',
  'egg',
  'beef',
  'pork',
  'meat',
  'keema',
  'non-veg',
  'non veg',
];

const isVegetarianListing = (listing) => {
  const haystack = [
    listing.foodName,
    listing.description,
    ...(listing.ingredients || []),
  ]
    .join(' ')
    .toLowerCase();
  return !NON_VEG_KEYWORDS.some((kw) => haystack.includes(kw));
};

const haversineKm = (coordsA, coordsB) => {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB)) return null;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  if ([lng1, lat1, lng2, lat2].some((n) => typeof n !== 'number')) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
};

export const getUserPreferences = async (userId) => {
  if (!userId) return null;
  return UserFoodPreference.findOne({ userId });
};

export const upsertUserPreferences = async (userId, updates) => {
  const allowed = {};
  if (['all', 'veg', 'non_veg'].includes(updates.dietaryPreference)) {
    allowed.dietaryPreference = updates.dietaryPreference;
  }
  if (updates.maxBudget !== undefined) {
    allowed.maxBudget = updates.maxBudget === null || updates.maxBudget === '' ? null : Number(updates.maxBudget);
  }
  if (Array.isArray(updates.preferredCategories)) {
    allowed.preferredCategories = updates.preferredCategories.map((c) => String(c).toLowerCase());
  }
  if (updates.maxDistanceKm !== undefined) {
    allowed.maxDistanceKm = Math.min(100, Math.max(1, Number(updates.maxDistanceKm) || 15));
  }
  if (['en', 'te', 'hi'].includes(updates.preferredLanguage)) {
    allowed.preferredLanguage = updates.preferredLanguage;
  }

  return UserFoodPreference.findOneAndUpdate(
    { userId },
    { $set: allowed },
    { upsert: true, new: true, runValidators: true }
  );
};

export const getPersonalizedRecommendations = async ({ user = null, query = {} }) => {
  await processListingExpirations();

  const savedPrefs = user ? await UserFoodPreference.findOne({ userId: user._id }) : null;

  const dietaryPreference = query.dietaryPreference || savedPrefs?.dietaryPreference || 'all';
  const maxBudget =
    query.maxBudget !== undefined && query.maxBudget !== ''
      ? Number(query.maxBudget)
      : savedPrefs?.maxBudget ?? null;
  const maxDistanceKm =
    query.maxDistanceKm !== undefined && query.maxDistanceKm !== ''
      ? Number(query.maxDistanceKm)
      : savedPrefs?.maxDistanceKm || 25;
  const preferredCategories = query.category
    ? [String(query.category).toLowerCase()]
    : savedPrefs?.preferredCategories || [];

  const userCoords =
    query.lng !== undefined && query.lat !== undefined
      ? [Number(query.lng), Number(query.lat)]
      : user?.location?.coordinates || [80.648, 16.5062];

  const verifiedRestaurantIds = await Restaurant.find({
    verificationStatus: { $in: getAllowedRestaurantStatuses() },
  }).distinct('_id');

  const now = new Date();
  const candidates = await FoodListing.find({
    restaurantId: { $in: verifiedRestaurantIds },
    listingType: 'discounted',
    status: { $in: ['available', 'partially_reserved'] },
    quantityAvailable: { $gt: 0 },
    pickupDeadline: { $gt: now },
    ...(maxBudget !== null && !Number.isNaN(maxBudget)
      ? { discountedPrice: { $lte: maxBudget } }
      : {}),
  })
    .populate('restaurantId', 'restaurantName address rating location profileImage')
    .lean();

  // Learn strictly from the current user's own past completed orders (never another user's)
  const pastCategoryCounts = {};
  if (user?._id) {
    const pastOrders = await Order.find({
      customerId: user._id,
      orderStatus: 'completed',
    })
      .populate('items.foodListingId', 'category')
      .limit(20)
      .lean();

    for (const ord of pastOrders) {
      for (const item of ord.items || []) {
        const cat = item.foodListingId?.category;
        if (cat) pastCategoryCounts[cat] = (pastCategoryCounts[cat] || 0) + 1;
      }
    }
  }

  const ranked = [];

  for (const listing of candidates) {
    const isVeg = isVegetarianListing(listing);
    if (dietaryPreference === 'veg' && !isVeg) continue;
    if (dietaryPreference === 'non_veg' && isVeg) continue;

    const coords = listing.location?.coordinates || listing.restaurantId?.location?.coordinates;
    const distanceKm = haversineKm(userCoords, coords);
    if (distanceKm !== null && distanceKm > maxDistanceKm) continue;

    let score = 0;
    const reasons = [];

    if (dietaryPreference === 'veg' && isVeg) {
      score += 25;
      reasons.push('matches your vegetarian preference');
    } else if (dietaryPreference === 'non_veg' && !isVeg) {
      score += 25;
      reasons.push('matches your non-vegetarian preference');
    }

    if (maxBudget !== null && listing.discountedPrice <= maxBudget) {
      score += 25;
      reasons.push(`is within your ₹${maxBudget} budget`);
    }

    if (preferredCategories.includes(listing.category)) {
      score += 20;
      reasons.push(`matches your preferred ${listing.category} category`);
    }

    if (pastCategoryCounts[listing.category]) {
      score += Math.min(15, pastCategoryCounts[listing.category] * 5);
      reasons.push('aligns with your past completed orders');
    }

    if (distanceKm !== null) {
      score += Math.max(0, 20 - distanceKm);
      if (distanceKm <= 5) {
        reasons.push(`is nearby (${distanceKm} km away)`);
      }
    }

    const discountPct =
      listing.originalPrice > 0
        ? Math.round(((listing.originalPrice - listing.discountedPrice) / listing.originalPrice) * 100)
        : 0;
    score += discountPct * 0.2;
    if (discountPct >= 40) {
      reasons.push(`offers ${discountPct}% off`);
    }

    ranked.push({
      listing,
      distanceKm,
      score: Number(score.toFixed(2)),
      matchedReasons: reasons,
      explanation:
        reasons.length > 0
          ? `Recommended because it ${reasons.slice(0, 2).join(' and ')}.`
          : `Recommended available surplus meal (${discountPct}% off) ready before pickup deadline.`,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, Number(query.limit) || 6);

  // Optionally polish explanations with LLM when explicitly requested & configured
  if (query.useLLM === 'true' && top.length > 0 && isLLMConfigured()) {
    try {
      const promptItems = top.map((r, i) => ({
        idx: i,
        foodName: r.listing.foodName,
        price: r.listing.discountedPrice,
        distanceKm: r.distanceKm,
        matchedCriteria: r.matchedReasons,
      }));
      const llmRes = await generateText({
        systemPrompt:
          'Generate one short, factual, friendly sentence per item explaining why it is recommended using ONLY the provided matchedCriteria. Return JSON: { "explanations": ["..."] }.',
        messages: [{ role: 'user', content: JSON.stringify(promptItems) }],
        temperature: 0.2,
        maxTokens: 400,
        jsonMode: true,
      });
      const parsed = parseJSONFromLLM(llmRes.text);
      if (Array.isArray(parsed.explanations)) {
        top.forEach((item, idx) => {
          if (parsed.explanations[idx]) {
            item.explanation = String(parsed.explanations[idx]);
          }
        });
      }
    } catch {
      // Fall back cleanly to deterministic explanation
    }
  }

  return {
    preferencesApplied: {
      dietaryPreference,
      maxBudget,
      maxDistanceKm,
      preferredCategories,
    },
    recommendations: top,
  };
};
