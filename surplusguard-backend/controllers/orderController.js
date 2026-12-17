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
import {
  createPickupCredentialRecord,
  signShortLivedPickupToken,
  verifyAndBurnPickupCredential,
} from '../services/pickupCredentialService.js';
import { confirmPickupPaymentInternal } from './paymentController.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { isRestaurantAllowedInActiveMode } from '../utils/demoMode.js';
import { recordActivity } from '../services/activityService.js';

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

  const { items, pickupTime, pickupSlotId, idempotencyKey, paymentMethod = 'pay_at_pickup' } = req.body;
  const allowedMethods = ['pay_at_pickup', 'cash_on_pickup', 'upi_on_pickup'];
  const normalizedMethod = allowedMethods.includes(paymentMethod) ? paymentMethod : 'pay_at_pickup';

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
    let bookedSlotIdForRollback = null;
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

        reservedForRollback.push({
          foodListingId: listing._id,
          quantity: item.quantity,
          pickupDeadline: listing.pickupDeadline,
        });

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
      if (!targetRestaurant || !isRestaurantAllowedInActiveMode(targetRestaurant.verificationStatus)) {
        throw new AppError('Orders can only be placed with verified or demo-enabled restaurants.', 403);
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
        bookedSlotIdForRollback = bookedSlot._id;
      }

    const rawOtp = generatePickupCode();
    let maxDeadlineMs = Date.now() + 24 * 60 * 60 * 1000;
    for (const r of reservedForRollback) {
      if (r.pickupDeadline) {
        maxDeadlineMs = Math.max(maxDeadlineMs, new Date(r.pickupDeadline).getTime());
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
          pickupCode: rawOtp,
          paymentMethod: normalizedMethod,
          paymentStatus: 'pending',
          paymentAuditHistory: [
            {
              status: 'pending',
              method: normalizedMethod,
              note: 'Order placed with Pay at Pickup',
              actorId: req.user._id,
              actorRole: 'customer',
              timestamp: new Date(),
            },
          ],
          orderStatus: 'pending',
          orderedAt: new Date(),
          requestedAt: new Date(),
          scheduledAt: pickupTime ? new Date(pickupTime) : new Date(),
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      ],
      { session }
    );

    await Payment.create(
      [
        {
          orderId: order._id,
          customerId: req.user._id,
          restaurantId,
          amount: totalAmount,
          currency: 'INR',
          paymentMethod: normalizedMethod,
          paymentStatus: 'pending',
          auditTrail: [
            {
              status: 'pending',
              method: normalizedMethod,
              note: 'Awaiting Pay at Pickup collection at restaurant counter',
              actorId: req.user._id,
              actorRole: 'customer',
              timestamp: new Date(),
            },
          ],
        },
      ],
      { session }
    );

    await createPickupCredentialRecord(
      {
        credentialType: 'order',
        orderId: order._id,
        ownerUserId: req.user._id,
        restaurantId,
        rawOtp,
        expiresAt: new Date(maxDeadlineMs),
      },
      session
    );

      createdOrder = order;
    } catch (err) {
      // Manual rollback when running on standalone MongoDB (session === null)
      if (!session) {
        if (bookedSlotIdForRollback) {
          await PickupSlot.findOneAndUpdate(
            { _id: bookedSlotIdForRollback, bookedCount: { $gte: 1 } },
            { $inc: { bookedCount: -1 } }
          );
        }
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

  await recordActivity({
    entityType: 'order',
    entityId: createdOrder._id,
    actorId: req.user._id,
    actorRole: 'customer',
    action: 'order.requested',
    description: `Placed order ${createdOrder.orderId} for ₹${createdOrder.totalAmount}`,
    newStatus: 'pending',
  });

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
  order.approvedAt = new Date();
  await order.save();

  await recordActivity({
    entityType: 'order',
    entityId: order._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'order.approved',
    description: `Restaurant accepted order ${order.orderId}`,
    previousStatus: 'pending',
    newStatus: 'confirmed',
  });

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
    const prevOrderStatus = order.orderStatus;
    order.orderStatus = 'rejected';
    order.rejectedAt = new Date();
    order.cancellationReason = req.body?.reason || 'Rejected by restaurant';
    const now = new Date();
    if (order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
      order.paymentAuditHistory = order.paymentAuditHistory || [];
      order.paymentAuditHistory.push({
        status: 'refunded',
        method: order.paymentMethod || 'pay_at_pickup',
        note: 'Order rejected after payment; marked refunded for manual reconciliation',
        actorId: req.user._id,
        actorRole: req.user.role,
        timestamp: now,
      });
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'paid' },
        {
          $set: { paymentStatus: 'refunded' },
          $push: {
            auditTrail: {
              status: 'refunded',
              method: order.paymentMethod || 'pay_at_pickup',
              note: 'Order rejected after payment',
              actorId: req.user._id,
              actorRole: req.user.role,
              timestamp: now,
            },
          },
        },
        { session }
      );
    } else if (order.paymentStatus === 'pending') {
      order.paymentStatus = 'cancelled';
      order.paymentAuditHistory = order.paymentAuditHistory || [];
      order.paymentAuditHistory.push({
        status: 'cancelled',
        method: order.paymentMethod || 'pay_at_pickup',
        note: 'Order rejected by restaurant; Pay at Pickup cancelled',
        actorId: req.user._id,
        actorRole: req.user.role,
        timestamp: now,
      });
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'pending' },
        {
          $set: { paymentStatus: 'cancelled' },
          $push: {
            auditTrail: {
              status: 'cancelled',
              method: order.paymentMethod || 'pay_at_pickup',
              note: 'Order rejected by restaurant',
              actorId: req.user._id,
              actorRole: req.user.role,
              timestamp: now,
            },
          },
        },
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

  await recordActivity({
    entityType: 'order',
    entityId: order._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'order.rejected',
    description: `Rejected order ${order.orderId}: ${order.cancellationReason}`,
    newStatus: 'rejected',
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

  await recordActivity({
    entityType: 'order',
    entityId: order._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'order.ready_for_pickup',
    description: `Marked order ${order.orderId} ready for pickup`,
    previousStatus: 'confirmed',
    newStatus: 'ready_for_pickup',
  });

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Ready for Pickup',
    message: `Your order ${order.orderId} is ready for pickup! Open your Pickup Pass to view your QR and verification code.`,
    type: 'order_ready',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return sendSuccess(res, 200, 'Order marked ready for pickup', { order });
});

export const getOrderPickupPass = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id)
    .select('+pickupCode')
    .populate('restaurantId', 'restaurantName address phone');

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  if (!order.customerId.equals(req.user._id)) {
    throw new AppError('Only the owning customer can view this pickup pass.', 403);
  }

  if (['cancelled', 'rejected', 'expired'].includes(order.orderStatus)) {
    throw new AppError(`Pickup pass is unavailable for ${order.orderStatus} orders.`, 400);
  }

  const verificationToken = signShortLivedPickupToken({
    credentialType: 'order',
    entityId: order._id,
    ownerUserId: req.user._id,
  });

  return sendSuccess(res, 200, 'Protected pickup credential retrieved', {
    pickupPass: {
      orderId: order.orderId,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount,
      pickupCode: order.pickupCode,
      verificationToken,
      qrPayload: JSON.stringify({
        type: 'order',
        orderId: order.orderId,
        pickupCode: order.pickupCode,
        token: verificationToken,
      }),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    },
  });
});

export const verifyOrderPickup = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const order = await Order.findById(req.params.id)
    .select('+pickupCode')
    .populate('customerId', 'name email phone')
    .populate('restaurantId', 'userId restaurantName address phone');

  if (!order) {
    throw new AppError('Order not found', 404);
  }
  if (!order.restaurantId?.userId?.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can verify order pickup.', 403);
  }

  if (!['confirmed', 'ready_for_pickup'].includes(order.orderStatus)) {
    throw new AppError(`Cannot verify pickup for order with status '${order.orderStatus}'.`, 400);
  }

  await verifyAndBurnPickupCredential({
    credentialType: 'order',
    entityId: order._id,
    providedOtp: req.body.pickupCode,
    legacyPlainOtp: order.pickupCode,
  });

  let verifiedOrder;
  const now = new Date();
  const pendingWasPaidNow = order.paymentStatus === 'pending';
  await runInTransaction(async (session) => {
    const nextPaymentStatus = pendingWasPaidNow ? 'paid' : order.paymentStatus;
    const setFields = {
      orderStatus: 'completed',
      pickedUpAt: now,
      completedAt: now,
      paymentStatus: nextPaymentStatus,
    };
    if (pendingWasPaidNow) {
      setFields.paymentConfirmedBy = req.user._id;
      setFields.paymentConfirmedAt = now;
    }

    const updateOp = { $set: setFields };
    if (pendingWasPaidNow) {
      updateOp.$push = {
        paymentAuditHistory: {
          status: 'paid',
          method: order.paymentMethod || 'pay_at_pickup',
          note: 'Pay at Pickup payment confirmed at OTP pickup handover',
          actorId: req.user._id,
          actorRole: 'restaurant',
          timestamp: now,
        },
      };
    }

    const lockedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        orderStatus: { $in: ['confirmed', 'ready_for_pickup'] },
      },
      updateOp,
      { new: true, session }
    );

    if (!lockedOrder) {
      throw new AppError('Order pickup has already been verified or order is not ready.', 409);
    }

    if (pendingWasPaidNow) {
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'pending' },
        {
          $set: {
            paymentStatus: 'paid',
            confirmedBy: req.user._id,
            confirmedAt: now,
          },
          $push: {
            auditTrail: {
              status: 'paid',
              method: order.paymentMethod || 'pay_at_pickup',
              note: 'Confirmed during pickup OTP verification',
              actorId: req.user._id,
              actorRole: 'restaurant',
              timestamp: now,
            },
          },
        },
        { session }
      );
    }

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

    verifiedOrder = lockedOrder;
  });

  await createNotification({
    userId: order.customerId._id,
    title: 'Order Completed',
    message: `Thank you! Pickup for order ${order.orderId} has been verified and completed.`,
    type: 'order_completed',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'order.pickup_verified',
    entityType: 'Order',
    entityId: order._id,
    summary: `Verified pickup completion for order ${order.orderId}`,
    ipAddress: req.ip,
  });

  await recordActivity({
    entityType: 'order',
    entityId: order._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'order.completed',
    description: `Verified pickup & completed order ${order.orderId}`,
    previousStatus: order.orderStatus,
    newStatus: 'completed',
  });

  return sendSuccess(res, 200, 'Order pickup verified and completed', { order: verifiedOrder });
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
    order.cancelledAt = new Date();
    order.cancellationReason = req.body?.reason || 'Cancelled by customer';
    const now = new Date();
    if (order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
      order.paymentAuditHistory = order.paymentAuditHistory || [];
      order.paymentAuditHistory.push({
        status: 'refunded',
        method: order.paymentMethod || 'pay_at_pickup',
        note: 'Cancelled after payment; marked refunded',
        actorId: req.user._id,
        actorRole: req.user.role,
        timestamp: now,
      });
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'paid' },
        {
          $set: { paymentStatus: 'refunded' },
          $push: {
            auditTrail: {
              status: 'refunded',
              method: order.paymentMethod || 'pay_at_pickup',
              note: 'Order cancelled after payment',
              actorId: req.user._id,
              actorRole: req.user.role,
              timestamp: now,
            },
          },
        },
        { session }
      );
    } else if (order.paymentStatus === 'pending') {
      order.paymentStatus = 'cancelled';
      order.paymentAuditHistory = order.paymentAuditHistory || [];
      order.paymentAuditHistory.push({
        status: 'cancelled',
        method: order.paymentMethod || 'pay_at_pickup',
        note: 'Order cancelled by customer; Pay at Pickup cancelled',
        actorId: req.user._id,
        actorRole: req.user.role,
        timestamp: now,
      });
      await Payment.updateMany(
        { orderId: order._id, paymentStatus: 'pending' },
        {
          $set: { paymentStatus: 'cancelled' },
          $push: {
            auditTrail: {
              status: 'cancelled',
              method: order.paymentMethod || 'pay_at_pickup',
              note: 'Order cancelled by customer',
              actorId: req.user._id,
              actorRole: req.user.role,
              timestamp: now,
            },
          },
        },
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

export const confirmOrderPayment = asyncHandler(async (req, res) => {
  const { collectionMethod, collectionReference, note } = req.body || {};
  const result = await confirmPickupPaymentInternal({
    orderId: req.params.id,
    actorUser: req.user,
    collectionMethod,
    collectionReference,
    note,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Pay at Pickup collection confirmed', result);
});
