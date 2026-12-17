import ActivityHistory from '../models/ActivityHistory.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

/**
 * Record an immutable backend-timestamped activity event.
 * Deduplicates identical rapid consecutive events for the same entity/action/status.
 */
export const recordActivity = async ({
  entityType,
  entityId,
  actorId,
  actorRole = 'system',
  action,
  description,
  previousStatus = '',
  newStatus = '',
  metadata = {},
  isDemo = false,
}) => {
  if (!entityType || !entityId || !action || !description) return null;

  try {
    const recentCutoff = new Date(Date.now() - 2500);
    const duplicate = await ActivityHistory.findOne({
      entityType,
      entityId,
      action,
      previousStatus: String(previousStatus || ''),
      newStatus: String(newStatus || ''),
      createdAt: { $gte: recentCutoff },
    })
      .select('_id')
      .lean();

    if (duplicate) {
      return null;
    }

    return await ActivityHistory.create({
      entityType,
      entityId,
      actorId: actorId || undefined,
      actorRole: actorRole || 'system',
      action,
      description,
      previousStatus: String(previousStatus || ''),
      newStatus: String(newStatus || ''),
      metadata,
      isDemo: Boolean(isDemo),
    });
  } catch {
    return null;
  }
};

/**
 * Retrieve activity timeline securely scoped by role and ownership.
 */
export const getActivityTimeline = asyncHandler(async (req, res) => {
  const { entityType, entityId, scope, limit = 40 } = req.query;
  const maxLimit = Math.min(100, Math.max(1, Number(limit) || 40));

  // Admin can inspect any entity or platform-wide recent activities
  if (req.user.role === 'admin') {
    const query = {};
    if (entityType) query.entityType = entityType;
    if (entityId) query.entityId = entityId;
    const activities = await ActivityHistory.find(query)
      .populate('actorId', 'name role email')
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();
    return sendSuccess(res, 200, 'Platform activity timeline retrieved', { activities });
  }

  // Scoped entity lookup with ownership enforcement
  if (entityType && entityId) {
    if (entityType === 'order') {
      const order = await Order.findById(entityId).populate('restaurantId', 'userId');
      if (!order) throw new AppError('Order not found.', 404);
      const isCust = order.customerId.equals(req.user._id);
      const isRest = order.restaurantId?.userId?.equals(req.user._id);
      if (!isCust && !isRest) throw new AppError('Unauthorized to view this order timeline.', 403);
    } else if (entityType === 'donation') {
      const don = await DonationRequest.findById(entityId).populate('restaurantId', 'userId');
      if (!don) throw new AppError('Donation request not found.', 404);
      const isNgo = don.ngoId.equals(req.user._id);
      const isRest = don.restaurantId?.userId?.equals(req.user._id);
      if (!isNgo && !isRest) throw new AppError('Unauthorized to view this donation timeline.', 403);
    } else if (entityType === 'food') {
      const listing = await FoodListing.findById(entityId).populate('restaurantId', 'userId');
      if (!listing) throw new AppError('Food listing not found.', 404);
      if (!listing.restaurantId?.userId?.equals(req.user._id)) {
        throw new AppError('Unauthorized to view this listing timeline.', 403);
      }
    } else if (entityType === 'restaurant') {
      const rest = await Restaurant.findById(entityId);
      if (!rest || !rest.userId.equals(req.user._id)) {
        throw new AppError('Unauthorized to view this restaurant timeline.', 403);
      }
    } else if (!req.user._id.equals(entityId)) {
      throw new AppError('Unauthorized to view this activity timeline.', 403);
    }

    const activities = await ActivityHistory.find({ entityType, entityId })
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();
    return sendSuccess(res, 200, 'Entity activity timeline retrieved', { activities });
  }

  // Actor/portal overview feed strictly scoped to caller's own records
  const filter = { actorId: req.user._id };
  if (scope === 'restaurant' && req.user.role === 'restaurant') {
    const rest = await Restaurant.findOne({ userId: req.user._id }).select('_id');
    if (rest) {
      const [foodIds, orderIds, donIds] = await Promise.all([
        FoodListing.find({ restaurantId: rest._id }).distinct('_id'),
        Order.find({ restaurantId: rest._id }).distinct('_id'),
        DonationRequest.find({ restaurantId: rest._id }).distinct('_id'),
      ]);
      const scopedOr = [
        { actorId: req.user._id },
        { entityType: 'restaurant', entityId: rest._id },
        { entityType: 'food', entityId: { $in: foodIds } },
        { entityType: 'order', entityId: { $in: orderIds } },
        { entityType: 'donation', entityId: { $in: donIds } },
      ];
      const activities = await ActivityHistory.find({ $or: scopedOr })
        .populate('actorId', 'name role')
        .sort({ createdAt: -1 })
        .limit(maxLimit)
        .lean();
      return sendSuccess(res, 200, 'Restaurant activity timeline retrieved', { activities });
    }
  } else if (scope === 'ngo' && req.user.role === 'ngo') {
    const donIds = await DonationRequest.find({ ngoId: req.user._id }).distinct('_id');
    const activities = await ActivityHistory.find({
      $or: [{ actorId: req.user._id }, { entityType: 'donation', entityId: { $in: donIds } }],
    })
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();
    return sendSuccess(res, 200, 'NGO activity timeline retrieved', { activities });
  } else if (scope === 'customer' && req.user.role === 'customer') {
    const orderIds = await Order.find({ customerId: req.user._id }).distinct('_id');
    const activities = await ActivityHistory.find({
      $or: [{ actorId: req.user._id }, { entityType: 'order', entityId: { $in: orderIds } }],
    })
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .limit(maxLimit)
      .lean();
    return sendSuccess(res, 200, 'Customer activity timeline retrieved', { activities });
  }

  const activities = await ActivityHistory.find(filter)
    .populate('actorId', 'name role')
    .sort({ createdAt: -1 })
    .limit(maxLimit)
    .lean();

  return sendSuccess(res, 200, 'Activity timeline retrieved', { activities });
});
