import crypto from 'crypto';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

const isRazorpayConfigured = () => {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
};

export const createPaymentOrder = asyncHandler(async (req, res) => {
  const { orderId, paymentMethod = 'razorpay' } = req.body;
  if (!orderId) {
    throw new AppError('orderId is required.', 400);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (!order.customerId.equals(req.user._id)) {
    throw new AppError('You are not authorized to initiate payment for this order.', 403);
  }

  if (['cancelled', 'rejected'].includes(order.orderStatus)) {
    throw new AppError(`Cannot pay for an order with status '${order.orderStatus}'.`, 400);
  }

  if (order.paymentStatus === 'paid') {
    throw new AppError('This order has already been paid.', 400);
  }

  const amountPaise = Math.round(order.totalAmount * 100);

  if (isRazorpayConfigured()) {
    const authToken = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderId,
      }),
    });

    const gatewayData = await response.json();
    if (!response.ok) {
      throw new AppError(
        gatewayData?.error?.description || 'Failed to create Razorpay order.',
        502
      );
    }

    const payment = await Payment.create({
      orderId: order._id,
      customerId: req.user._id,
      amount: order.totalAmount,
      currency: 'INR',
      paymentMethod,
      razorpayOrderId: gatewayData.id,
      paymentStatus: 'created',
      gatewayResponse: {
        id: gatewayData.id,
        status: gatewayData.status,
        currency: gatewayData.currency,
      },
      isSandbox: false,
    });

    return sendSuccess(res, 201, 'Razorpay payment order created', {
      payment,
      gatewayOrder: {
        id: gatewayData.id,
        amount: gatewayData.amount,
        currency: gatewayData.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
      },
      mode: 'razorpay',
    });
  }

  // Clearly labelled development sandbox mock when Razorpay keys are not configured
  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'Payment gateway credentials are not configured in production environment.',
      503
    );
  }

  const sandboxOrderId = `order_sandbox_${crypto.randomBytes(6).toString('hex')}`;
  const payment = await Payment.create({
    orderId: order._id,
    customerId: req.user._id,
    amount: order.totalAmount,
    currency: 'INR',
    paymentMethod: 'sandbox_mock',
    razorpayOrderId: sandboxOrderId,
    paymentStatus: 'created',
    gatewayResponse: {
      mode: 'development_sandbox_mock',
      note: 'RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET not configured; using development sandbox order.',
    },
    isSandbox: true,
  });

  return sendSuccess(res, 201, 'Development sandbox payment order created (Razorpay unconfigured)', {
    payment,
    gatewayOrder: {
      id: sandboxOrderId,
      amount: amountPaise,
      currency: 'INR',
    },
    mode: 'sandbox_mock',
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw new AppError(
      'orderId, razorpayOrderId, razorpayPaymentId, and razorpaySignature are required.',
      400
    );
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  if (!order.customerId.equals(req.user._id)) {
    throw new AppError('You are not authorized to verify payment for this order.', 403);
  }

  const payment = await Payment.findOne({
    orderId: order._id,
    razorpayOrderId,
  });
  if (!payment) {
    throw new AppError('Matching payment order record not found.', 404);
  }

  let secretToVerify;
  if (isRazorpayConfigured() && !payment.isSandbox) {
    secretToVerify = process.env.RAZORPAY_KEY_SECRET;
  } else if (process.env.NODE_ENV !== 'production' && payment.isSandbox) {
    // Development sandbox signature secret clearly separated from live Razorpay
    secretToVerify = 'sandbox_dev_secret';
  } else {
    throw new AppError('Payment verification is unavailable without gateway configuration.', 503);
  }

  const expectedSignature = crypto
    .createHmac('sha256', secretToVerify)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (expectedSignature !== razorpaySignature) {
    payment.paymentStatus = 'failed';
    payment.gatewayResponse = {
      ...payment.gatewayResponse,
      verificationError: 'Signature mismatch',
    };
    await payment.save();
    order.paymentStatus = 'failed';
    await order.save();
    throw new AppError('Payment signature verification failed.', 400);
  }

  payment.transactionId = razorpayPaymentId;
  payment.paymentStatus = 'paid';
  payment.gatewayResponse = {
    ...payment.gatewayResponse,
    verifiedAt: new Date().toISOString(),
    razorpayPaymentId,
  };
  await payment.save();

  order.paymentStatus = 'paid';
  await order.save();

  return sendSuccess(res, 200, 'Payment verified successfully', { payment, order });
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
  return sendSuccess(res, 200, 'Payment details retrieved successfully', { payments });
});
