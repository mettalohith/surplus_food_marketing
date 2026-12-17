import GroupOrder from '../models/GroupOrder.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import { runInTransaction } from '../config/db.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';
import { isRestaurantAllowedInActiveMode } from '../utils/demoMode.js';

export const createGroupOrder = asyncHandler(async (req, res) => {
  await processListingExpirations();
  const { foodListingId, quantity = 1, pickupTime } = req.body;
  const qty = Number(quantity);

  if (!foodListingId || Number.isNaN(qty) || qty < 1) {
    throw new AppError('Valid foodListingId and quantity >= 1 are required.', 400);
  }

  let groupOrder;
  let restaurant;

  await runInTransaction(async (session) => {
    let reservedListingId = null;
    try {
      const now = new Date();
      const listing = await FoodListing.findOneAndUpdate(
        {
          _id: foodListingId,
          listingType: 'discounted',
          status: { $in: ['available', 'partially_reserved'] },
          pickupDeadline: { $gt: now },
          quantityAvailable: { $gte: qty },
        },
        { $inc: { quantityAvailable: -qty, quantityReserved: qty } },
        { new: true, session }
      );

      if (!listing) {
        throw new AppError('Listing is unavailable, expired, or has insufficient quantity.', 400);
      }
      reservedListingId = listing._id;

      restaurant = await Restaurant.findById(listing.restaurantId).session(session);
      if (!restaurant || !isRestaurantAllowedInActiveMode(restaurant.verificationStatus)) {
        throw new AppError('Group orders can only be created for verified or demo-enabled restaurants.', 403);
      }

      listing.syncStatus();
      await listing.save({ session });

      const unitPrice = Number(listing.discountedPrice);
      const subtotal = Number((unitPrice * qty).toFixed(2));

      const [created] = await GroupOrder.create(
        [
          {
            groupCode: generateBusinessId('GRP'),
            creatorId: req.user._id,
            restaurantId: listing.restaurantId,
            foodListingId: listing._id,
            foodNameSnapshot: listing.foodName,
            unitPrice,
            members: [
              {
                userId: req.user._id,
                name: req.user.name,
                quantity: qty,
                subtotal,
                paymentStatus: 'pending',
              },
            ],
            totalQuantity: qty,
            totalAmount: subtotal,
            pickupTime: pickupTime ? new Date(pickupTime) : undefined,
            pickupCode: generatePickupCode(),
            status: 'open',
          },
        ],
        { session }
      );

      groupOrder = created;
    } catch (err) {
      if (!session && reservedListingId) {
        const restored = await FoodListing.findOneAndUpdate(
          { _id: reservedListingId, quantityReserved: { $gte: qty } },
          { $inc: { quantityAvailable: qty, quantityReserved: -qty } },
          { new: true }
        );
        if (restored) {
          restored.syncStatus();
          await restored.save();
        }
      }
      throw err;
    }
  });

  if (restaurant?.userId) {
    await createNotification({
      userId: restaurant.userId,
      title: 'New Community Group Order Opened',
      message: `${req.user.name} started group order ${groupOrder.groupCode} for ${groupOrder.foodNameSnapshot}.`,
      type: 'order_new',
      relatedId: groupOrder._id,
      relatedModel: 'GroupOrder',
    });
  }

  return sendSuccess(res, 201, 'Community group order created', { groupOrder });
});

export const getGroupOrderByCode = asyncHandler(async (req, res) => {
  const groupOrder = await GroupOrder.findOne({ groupCode: req.params.groupCode })
    .populate('restaurantId', 'restaurantName address phone')
    .populate('foodListingId', 'foodName quantityAvailable quantityUnit pickupDeadline discountedPrice foodImage');

  if (!groupOrder) {
    throw new AppError('Group order not found.', 404);
  }

  return sendSuccess(res, 200, 'Group order details retrieved', { groupOrder });
});

export const getMyGroupOrders = asyncHandler(async (req, res) => {
  const groupOrders = await GroupOrder.find({ 'members.userId': req.user._id })
    .populate('restaurantId', 'restaurantName address phone')
    .populate('foodListingId', 'foodName quantityAvailable quantityUnit pickupDeadline')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Your group orders retrieved', { groupOrders });
});

export const getRestaurantGroupOrders = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found.', 404);
  }

  const groupOrders = await GroupOrder.find({ restaurantId: restaurant._id })
    .populate('foodListingId', 'foodName quantityUnit pickupDeadline')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Restaurant group orders retrieved', { groupOrders });
});

export const joinGroupOrder = asyncHandler(async (req, res) => {
  await processListingExpirations();
  const qty = Number(req.body.quantity || 1);
  if (Number.isNaN(qty) || qty < 1) {
    throw new AppError('Quantity must be at least 1.', 400);
  }

  let updatedGroup;

  await runInTransaction(async (session) => {
    const groupOrder = await GroupOrder.findOne({ groupCode: req.params.groupCode }).session(session);
    if (!groupOrder) {
      throw new AppError('Group order not found.', 404);
    }
    if (groupOrder.status !== 'open') {
      throw new AppError(`Cannot join group order with status '${groupOrder.status}'.`, 400);
    }

    const now = new Date();
    const listing = await FoodListing.findOneAndUpdate(
      {
        _id: groupOrder.foodListingId,
        status: { $in: ['available', 'partially_reserved'] },
        pickupDeadline: { $gt: now },
        quantityAvailable: { $gte: qty },
      },
      { $inc: { quantityAvailable: -qty, quantityReserved: qty } },
      { new: true, session }
    );

    if (!listing) {
      throw new AppError('Insufficient remaining quantity or listing expired.', 400);
    }

    listing.syncStatus();
    await listing.save({ session });

    const existingMember = groupOrder.members.find((m) => m.userId.equals(req.user._id));
    const addedSubtotal = Number((groupOrder.unitPrice * qty).toFixed(2));

    if (existingMember) {
      existingMember.quantity += qty;
      existingMember.subtotal = Number((existingMember.subtotal + addedSubtotal).toFixed(2));
    } else {
      groupOrder.members.push({
        userId: req.user._id,
        name: req.user.name,
        quantity: qty,
        subtotal: addedSubtotal,
        paymentStatus: 'pending',
      });
    }

    groupOrder.totalQuantity += qty;
    groupOrder.totalAmount = Number((groupOrder.totalAmount + addedSubtotal).toFixed(2));
    await groupOrder.save({ session });
    updatedGroup = groupOrder;
  });

  return sendSuccess(res, 200, 'Joined group order successfully', { groupOrder: updatedGroup });
});

export const leaveGroupOrder = asyncHandler(async (req, res) => {
  let updatedGroup;

  await runInTransaction(async (session) => {
    const groupOrder = await GroupOrder.findById(req.params.id).session(session);
    if (!groupOrder) throw new AppError('Group order not found.', 404);
    if (groupOrder.status !== 'open') {
      throw new AppError('Can only leave an open group order.', 400);
    }

    const memberIdx = groupOrder.members.findIndex((m) => m.userId.equals(req.user._id));
    if (memberIdx < 0) {
      throw new AppError('You are not a member of this group order.', 403);
    }

    const member = groupOrder.members[memberIdx];
    const listing = await FoodListing.findOneAndUpdate(
      { _id: groupOrder.foodListingId, quantityReserved: { $gte: member.quantity } },
      { $inc: { quantityAvailable: member.quantity, quantityReserved: -member.quantity } },
      { new: true, session }
    );
    if (listing) {
      listing.syncStatus();
      await listing.save({ session });
    }

    groupOrder.totalQuantity -= member.quantity;
    groupOrder.totalAmount = Number(Math.max(0, groupOrder.totalAmount - member.subtotal).toFixed(2));
    groupOrder.members.splice(memberIdx, 1);

    if (groupOrder.members.length === 0) {
      groupOrder.status = 'cancelled';
    }
    await groupOrder.save({ session });
    updatedGroup = groupOrder;
  });

  return sendSuccess(res, 200, 'Left group order and restored quantity', { groupOrder: updatedGroup });
});

export const updateGroupOrderStatus = asyncHandler(async (req, res) => {
  const { action, pickupCode } = req.body;
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  const groupOrder = await GroupOrder.findById(req.params.id);

  if (!groupOrder) throw new AppError('Group order not found.', 404);
  if (!restaurant || !groupOrder.restaurantId.equals(restaurant._id)) {
    throw new AppError('Not authorized to manage this group order.', 403);
  }

  if (action === 'confirm' && groupOrder.status === 'open') {
    groupOrder.status = 'confirmed';
    await groupOrder.save();
    return sendSuccess(res, 200, 'Group order confirmed', { groupOrder });
  }

  if (action === 'ready' && ['open', 'confirmed'].includes(groupOrder.status)) {
    groupOrder.status = 'ready_for_pickup';
    await groupOrder.save();
    return sendSuccess(res, 200, 'Group order marked ready for pickup', { groupOrder });
  }

  if (action === 'verify-pickup') {
    if (!['open', 'confirmed', 'ready_for_pickup'].includes(groupOrder.status)) {
      throw new AppError('Group order cannot be completed in its current state.', 400);
    }
    if (String(pickupCode || '').trim() !== groupOrder.pickupCode) {
      throw new AppError('Invalid group pickup verification code.', 400);
    }

    let verifiedGroup;
    await runInTransaction(async (session) => {
      const lockedGroup = await GroupOrder.findOneAndUpdate(
        {
          _id: groupOrder._id,
          status: { $in: ['open', 'confirmed', 'ready_for_pickup'] },
        },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            'members.$[elem].paymentStatus': 'paid',
          },
        },
        {
          arrayFilters: [{ 'elem.paymentStatus': 'pending' }],
          new: true,
          session,
        }
      );

      if (!lockedGroup) {
        throw new AppError('Group order has already been completed or cannot be verified.', 409);
      }

      const listing = await FoodListing.findOneAndUpdate(
        { _id: groupOrder.foodListingId, quantityReserved: { $gte: groupOrder.totalQuantity } },
        {
          $inc: {
            quantityReserved: -groupOrder.totalQuantity,
            quantityCompleted: groupOrder.totalQuantity,
          },
        },
        { new: true, session }
      );
      if (listing) {
        listing.syncStatus();
        await listing.save({ session });
      }
      verifiedGroup = lockedGroup;
    });

    return sendSuccess(res, 200, 'Group order pickup verified and completed', { groupOrder: verifiedGroup });
  }

  throw new AppError('Invalid group order action.', 400);
});
