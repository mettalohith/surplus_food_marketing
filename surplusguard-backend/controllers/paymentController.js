import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Restaurant from '../models/Restaurant.js';
import { runInTransaction } from '../config/db.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { createNotification } from '../utils/notificationHelper.js';
import { recordAuditLog } from '../services/auditLogService.js';

/**
 * Shared atomic helper to confirm Pay-at-Pickup collection by owning restaurant staff or admin.
 * Prevents duplicate confirmations, validates order status, and maintains an immutable payment audit trail.
 */
export const confirmPickupPaymentInternal = async ({
  orderId,
  actorUser,
  collectionMethod = 'pay_at_pickup',
  collectionReference = '',
  note = '',
  ipAddress,
}) => {
  const allowedMethods = ['pay_at_pickup', 'cash_on_pickup', 'upi_on_pickup'];
  const normalizedMethod = allowedMethods.includes(collectionMethod)
    ? collectionMethod
    : 'pay_at_pickup';

  const order = await Order.findById(orderId).populate('restaurantId', 'userId restaurantName');
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (actorUser.role === 'customer') {
    throw new AppError('Customers cannot mark their own orders as paid.', 403);
  }

  if (actorUser.role === 'restaurant') {
    if (!order.restaurantId?.userId?.equals(actorUser._id)) {
      throw new AppError('Only the owning restaurant can confirm payment collection for this order.', 403);
    }
  } else if (actorUser.role !== 'admin') {
    throw new AppError('Only authorized restaurant staff or administrators can confirm pickup payment.', 403);
  }

  if (['cancelled', 'rejected', 'expired'].includes(order.orderStatus)) {
    throw new AppError(`Cannot confirm payment for an order with status '${order.orderStatus}'.`, 400);
  }

  if (order.paymentStatus === 'paid') {
    throw new AppError('Payment has already been confirmed for this order.', 409);
  }

  const now = new Date();
  const auditNote =
    note ||
    `Pay at Pickup payment confirmed via ${normalizedMethod.replace(/_/g, ' ')}${
      collectionReference ? ` (Ref: ${collectionReference})` : ''
    }`;

  let updatedOrder;
  let updatedPayment;

  await runInTransaction(async (session) => {
    updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: 'pending' },
      {
        $set: {
          paymentStatus: 'paid',
          paymentMethod: normalizedMethod,
          paymentConfirmedBy: actorUser._id,
          paymentConfirmedAt: now,
        },
        $push: {
          paymentAuditHistory: {
            status: 'paid',
            method: normalizedMethod,
            note: auditNote,
            actorId: actorUser._id,
            actorRole: actorUser.role,
            timestamp: now,
          },
        },
      },
      { new: true, session }
    );

    if (!updatedOrder) {
      throw new AppError('Payment was already processed or order is ineligible.', 409);
    }

    updatedPayment = await Payment.findOneAndUpdate(
      { orderId: order._id, paymentStatus: 'pending' },
      {
        $set: {
          paymentStatus: 'paid',
          paymentMethod: normalizedMethod,
          collectionReference: collectionReference || undefined,
          confirmedBy: actorUser._id,
          confirmedAt: now,
        },
        $push: {
          auditTrail: {
            status: 'paid',
            method: normalizedMethod,
            note: auditNote,
            actorId: actorUser._id,
            actorRole: actorUser.role,
            timestamp: now,
          },
        },
      },
      { new: true, session }
    );

    if (!updatedPayment) {
      [updatedPayment] = await Payment.create(
        [
          {
            orderId: order._id,
            customerId: order.customerId,
            restaurantId: order.restaurantId?._id || order.restaurantId,
            amount: order.totalAmount,
            currency: 'INR',
            paymentMethod: normalizedMethod,
            collectionReference: collectionReference || undefined,
            paymentStatus: 'paid',
            confirmedBy: actorUser._id,
            confirmedAt: now,
            auditTrail: [
              {
                status: 'paid',
                method: normalizedMethod,
                note: auditNote,
                actorId: actorUser._id,
                actorRole: actorUser.role,
                timestamp: now,
              },
            ],
          },
        ],
        { session }
      );
    }
  });

  await recordAuditLog({
    actorId: actorUser._id,
    actorRole: actorUser.role,
    action: 'payment.pay_at_pickup_confirmed',
    entityType: 'Order',
    entityId: order._id,
    summary: `Confirmed Pay at Pickup (₹${order.totalAmount}) for order ${order.orderId} via ${normalizedMethod}`,
    metadata: {
      orderId: order.orderId,
      paymentMethod: normalizedMethod,
      amount: order.totalAmount,
    },
    ipAddress,
  });

  await createNotification({
    userId: order.customerId,
    title: 'Pay at Pickup Confirmed',
    message: `Your payment of ₹${order.totalAmount} for order ${order.orderId} has been confirmed at pickup.`,
    type: 'system',
    relatedId: order._id,
    relatedModel: 'Order',
  });

  return { order: updatedOrder, payment: updatedPayment };
};

export const confirmPayAtPickup = asyncHandler(async (req, res) => {
  const { collectionMethod, collectionReference, note } = req.body || {};
  const result = await confirmPickupPaymentInternal({
    orderId: req.params.orderId,
    actorUser: req.user,
    collectionMethod,
    collectionReference,
    note,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Pay at Pickup collection confirmed', result);
});

export const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ customerId: req.user._id })
    .populate('orderId', 'orderId orderStatus totalAmount')
    .populate('restaurantId', 'restaurantName')
    .sort({ createdAt: -1 })
    .limit(50);

  return sendSuccess(res, 200, 'Customer payments retrieved successfully', { payments });
});

export const getPaymentByOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  const isCustomer = order.customerId.equals(req.user._id);
  const isAdmin = req.user.role === 'admin';
  let isRestaurantOwner = false;
  if (req.user.role === 'restaurant') {
    const restaurant = await Restaurant.findOne({ userId: req.user._id });
    isRestaurantOwner = Boolean(restaurant && order.restaurantId.equals(restaurant._id));
  }

  if (!isCustomer && !isRestaurantOwner && !isAdmin) {
    throw new AppError('You are not authorized to view payment details for this order.', 403);
  }

  const payments = await Payment.find({ orderId: order._id }).sort({ createdAt: -1 });
  return sendSuccess(res, 200, 'Pay at Pickup details retrieved successfully', {
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod || 'pay_at_pickup',
    payments,
  });
});
