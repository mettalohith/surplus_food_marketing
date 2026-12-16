import Order from '../models/Order.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import Payment from '../models/Payment.js';
import PickupSlot from '../models/PickupSlot.js';
import { runInTransaction } from '../config/db.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';
import { offerWaitlistOnRelease } from './waitlistController.js';

const getOrderWithOwnership = async (orderIdParam, user) => {
  const order = await Order.findById(orderIdParam)
    .populate('customerId', 'name email phone')
    .populate('restaurantId', 'userId restaurantName address phone');

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  const isCustomer = order.customerId?._id?.equals(user._id);
  const isRestaurantOwner = order.restaurantId?.userId?.equals(user._id);
  const isAdmin = user.role === 'admin';

  if (!isCustomer && !isRestaurantOwner && !isAdmin) {
    throw new AppError('You are not authorized to access this order.', 403);
  }

  return order;
};

const releaseOrderQuantities = async (order, session) => {
  for (const item of order.items) {
    const listing = await FoodListing.findOneAndUpdate(
      { _id: item.foodListingId, quantityReserved: { $gte: item.quantity } },
      { $inc: { quantityAvailable: item.quantity, quantityReserved: -item.quantity } },
      { new: true, session }
    );
    if (listing) {
      listing.syncStatus();
      await listing.save({ session });
    }
  }
};

export const createOrder = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const { items, pickupTime, pickupSlotId, idempotencyKey } = req.body;

  if (idempotencyKey) {
    const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey });
    if (existing) {
      return sendSuccess(res, 200, 'Order already processed (idempotent request)', {
        order: existing,
      });
    }
  }

  // Merge duplicate foodListingIds in the same cart payload
  const mergedMap = new Map();
  for (const item of items) {
    const qty = Number(item.quantity);
    mergedMap.set(
      String(item.foodListingId),
      (mergedMap.get(String(item.foodListingId)) || 0) + qty
    );
  }
  const normalizedItems = Array.from(mergedMap.entries()).map(([foodListingId, quantity]) => ({
    foodListingId,
    quantity,
  }));

  let createdOrder;
  let targetRestaurant;

  await runInTransaction(async (session) => {
    const reservedForRollback = [];
    const orderItems = [];
    let restaurantId = null;
    let totalAmount = 0;

    try {
      const now = new Date();

      for (const item of normalizedItems) {
        // Atomically reserve quantity only if listing is discounted, active, non-expired, and has sufficient stock
        const listing = await FoodListing.findOneAndUpdate(
          {
            _id: item.foodListingId,
            listingType: 'discounted',
            status: { $in: ['available', 'partially_reserved'] },
            pickupDeadline: { $gt: now },
            quantityAvailable: { $gte: item.quantity },
          },
          {
            $inc: {
              quantityAvailable: -item.quantity,
              quantityReserved: item.quantity,
            },
          },
          { new: true, session }
        );

        if (!listing) {
          const existingListing = await FoodListing.findById(item.foodListingId).session(session);
          if (!existingListing) {
            throw new AppError('Food listing not found.', 404);
          }
          if (existingListing.listingType !== 'discounted') {
            throw new AppError('Only discounted food listings can be purchased via orders.', 400);
          }
          if (
            existingListing.status === 'expired' ||
            existingListing.status === 'removed' ||
            existingListing.pickupDeadline <= now
          ) {
            throw new AppError('This food listing has expired or been removed.', 400);
          }
          throw new AppError(
            `Insufficient quantity available for "${existingListing.foodName}". Available: ${existingListing.quantityAvailable}.`,
            400
          );
        }

        reservedForRollback.push({ foodListingId: listing._id, quantity: item.quantity });

        if (!restaurantId) {
          restaurantId = listing.restaurantId;
        } else if (!restaurantId.equals(listing.restaurantId)) {
          throw new AppError('All items in a single order must belong to the same restaurant.', 400);
        }

        listing.syncStatus();
        await listing.save({ session });

        // Always compute prices on the server
        const unitPrice = Number(listing.discountedPrice);
        const originalUnitPrice = Number(listing.originalPrice);
        const subtotal = Number((unitPrice * item.quantity).toFixed(2));
        totalAmount = Number((totalAmount + subtotal).toFixed(2));

        orderItems.push({
          foodListingId: listing._id,
          foodNameSnapshot: listing.foodName,
          quantity: item.quantity,
          unitPrice,
          originalUnitPrice,
          subtotal,
        });
      }

      targetRestaurant = await Restaurant.findById(restaurantId).session(session);
      if (!targetRestaurant || targetRestaurant.verificationStatus !== 'verified') {
        throw new AppError('Orders can only be placed with verified restaurants.', 403);
      }

      if (pickupSlotId) {
        const bookedSlot = await PickupSlot.findOneAndUpdate(
          {
            _id: pickupSlotId,
            restaurantId,
            isActive: true,
            endTime: { $gt: new Date() },
            $expr: { $lt: ['$bookedCount', '$maxCapacity'] },
          },
          { $inc: { bookedCount: 1 } },
          { new: true, session }
        );
        if (!bookedSlot) {
          throw new AppError('Selected pickup slot is full or no longer available.', 400);
        }
      }

      const [order] = await Order.create(
        [
          {
            orderId: generateBusinessId('ORD'),
            customerId: req.user._id,
            restaurantId,
            items: orderItems,
            totalAmount,
            pickupTime: pickupTime ? new Date(pickupTime) : undefined,
            ...(pickupSlotId ? { pickupSlotId } : {}),
            pickupCode: generatePickupCode(),
            paymentStatus: 'pending',
            orderStatus: 'pending',
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        { session }
      );

      createdOrder = order;
    } catch (err) {
      // Manual rollback when running on standalone MongoDB (session === null)
      if (!session && reservedForRollback.length > 0) {
        for (const r of reservedForRollback) {
          const l = await FoodListing.findOneAndUpdate(
            { _id: r.foodListingId, quantityReserved: { $gte: r.quantity } },
            { $inc: { quantityAvailable: r.quantity, quantityReserved: -r.quantity } },
            { new: true }
          );
          if (l) {
            l.syncStatus();
            await l.save();
          }
        }
      }
      throw err;
    }
  });

  if (targetRestaurant?.userId) {
    await createNotification({
      userId: targetRestaurant.userId,
      title: 'New Discounted Order Received',
      message: `Order ${createdOrder.orderId} for ₹${createdOrder.totalAmount} has been placed.`,
      type: 'order_new',
      relatedId: createdOrder._id,
      relatedModel: 'Order',
    });
  }

  return sendSuccess(res, 201, 'Order placed successfully', { order: createdOrder });
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const query = { customerId: req.user._id };
  if (status) query.orderStatus = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [orders, total] = await Promise.all([
    Order.find(query)
      .populate('restaurantId', 'restaurantName address phone profileImage')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Order.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Customer orders retrieved successfully', {
    orders,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const getRestaurantOrders = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found.', 404);
  }

  const { status, page = 1, limit = 20 } = req.query;
  const query = { restaurantId: restaurant._id };
  if (status) query.orderStatus = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [orders, total] = await Promise.all([
    Order.find(query)
      .populate('customerId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Order.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Restaurant orders retrieved successfully', {
    orders,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const getOrderById = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  return sendSuccess(res, 200, 'Order retrieved successfully', { order });
});

export const acceptOrder = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  if (!order.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can accept this order.', 403);
  }
  if (order.orderStatus !== 'pending') {
    throw new AppError(`Cannot accept an order with status '${order.orderStatus}'.`, 400);
  }

  order.orderStatus = 'confirmed';
  await order.save();

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Accepted',
    message: `Your order ${order.orderId} has been accepted by ${order.restaurantId.restaurantName}.`,
    type: 'order_accepted',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return sendSuccess(res, 200, 'Order accepted successfully', { order });
});

export const rejectOrder = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  if (!order.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can reject this order.', 403);
  }
  if (!['pending', 'confirmed'].includes(order.orderStatus)) {
    throw new AppError(`Cannot reject an order with status '${order.orderStatus}'.`, 400);
  }

  await runInTransaction(async (session) => {
    await releaseOrderQuantities(order, session);
    if (order.pickupSlotId) {
      await PickupSlot.findOneAndUpdate(
        { _id: order.pickupSlotId, bookedCount: { $gte: 1 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }
    order.orderStatus = 'rejected';
    order.cancellationReason = req.body?.reason || 'Rejected by restaurant';
    if (order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'paid' },
        { paymentStatus: 'refunded' },
        { session }
      );
    }
    await order.save({ session });
  });

  for (const item of order.items) {
    await offerWaitlistOnRelease(item.foodListingId);
  }

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Rejected',
    message: `Your order ${order.orderId} was rejected. Reason: ${order.cancellationReason}`,
    type: 'order_rejected',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return sendSuccess(res, 200, 'Order rejected and reserved quantities released', { order });
});

export const markOrderReady = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  if (!order.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can mark this order ready.', 403);
  }
  if (order.orderStatus !== 'confirmed') {
    throw new AppError(`Order must be confirmed before marking ready (current: ${order.orderStatus}).`, 400);
  }

  order.orderStatus = 'ready_for_pickup';
  await order.save();

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Ready for Pickup',
    message: `Your order ${order.orderId} is ready for pickup! Use pickup code ${order.pickupCode}.`,
    type: 'order_ready',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return sendSuccess(res, 200, 'Order marked ready for pickup', { order });
});

export const verifyOrderPickup = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  if (!order.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can verify order pickup.', 403);
  }

  if (!['confirmed', 'ready_for_pickup'].includes(order.orderStatus)) {
    throw new AppError(`Cannot verify pickup for order with status '${order.orderStatus}'.`, 400);
  }

  if (String(req.body.pickupCode).trim() !== String(order.pickupCode).trim()) {
    throw new AppError('Invalid pickup verification code.', 400);
  }

  await runInTransaction(async (session) => {
    for (const item of order.items) {
      const listing = await FoodListing.findOneAndUpdate(
        { _id: item.foodListingId, quantityReserved: { $gte: item.quantity } },
        { $inc: { quantityReserved: -item.quantity, quantityCompleted: item.quantity } },
        { new: true, session }
      );
      if (listing) {
        listing.syncStatus();
        await listing.save({ session });
      }
    }

    order.orderStatus = 'completed';
    order.completedAt = new Date();
    if (order.paymentStatus === 'pending') {
      order.paymentStatus = 'paid';
    }
    await order.save({ session });
  });

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Completed',
    message: `Thank you! Pickup for order ${order.orderId} has been verified and completed.`,
    type: 'order_completed',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return sendSuccess(res, 200, 'Order pickup verified and completed', { order });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await getOrderWithOwnership(req.params.id, req.user);
  if (!order.customerId._id.equals(req.user._id)) {
    throw new AppError('Only the customer who placed this order can cancel it.', 403);
  }

  if (!['pending', 'confirmed'].includes(order.orderStatus)) {
    throw new AppError(`Cannot cancel order with status '${order.orderStatus}'.`, 400);
  }

  await runInTransaction(async (session) => {
    await releaseOrderQuantities(order, session);
    if (order.pickupSlotId) {
      await PickupSlot.findOneAndUpdate(
        { _id: order.pickupSlotId, bookedCount: { $gte: 1 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }
    order.orderStatus = 'cancelled';
    order.cancellationReason = req.body?.reason || 'Cancelled by customer';
    if (order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'paid' },
        { paymentStatus: 'refunded' },
        { session }
      );
    }
    await order.save({ session });
  });

  for (const item of order.items) {
    await offerWaitlistOnRelease(item.foodListingId);
  }

  if (order.restaurantId?.userId) {
    await createNotification({
      userId: order.restaurantId.userId,
      title: 'Order Cancelled',
      message: `Customer cancelled order ${order.orderId}. Reserved quantities have been released.`,
      type: 'order_cancelled',
      relatedId: order._id,
      relatedModel: 'Order',
    });
  }

  return sendSuccess(res, 200, 'Order cancelled successfully', { order });
});
