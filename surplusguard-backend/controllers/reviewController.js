import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Order from '../models/Order.js';
import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

const recalculateRestaurantRating = async (restaurantId) => {
  const stats = await Review.aggregate([
    { $match: { restaurantId: new mongoose.Types.ObjectId(restaurantId) } },
    {
      $group: {
        _id: '$restaurantId',
        averageRating: { $avg: '$rating' },
        totalReviews: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await Restaurant.findByIdAndUpdate(restaurantId, {
      rating: Number(stats[0].averageRating.toFixed(2)),
      totalReviews: stats[0].totalReviews,
    });
  } else {
    await Restaurant.findByIdAndUpdate(restaurantId, {
      rating: 0,
      totalReviews: 0,
    });
  }
};

export const createReview = asyncHandler(async (req, res) => {
  const { orderId, rating, comment } = req.body;

  if (!orderId || rating === undefined) {
    throw new AppError('orderId and rating are required.', 400);
  }

  const numericRating = Number(rating);
  if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('Rating must be a number between 1 and 5.', 400);
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (!order.customerId.equals(req.user._id)) {
    throw new AppError('You can only review your own orders.', 403);
  }

  if (order.orderStatus !== 'completed') {
    throw new AppError('Only completed orders can be reviewed.', 400);
  }

  const existing = await Review.findOne({ orderId: order._id });
  if (existing) {
    throw new AppError('You have already submitted a review for this order.', 409);
  }

  const review = await Review.create({
    customerId: req.user._id,
    restaurantId: order.restaurantId,
    orderId: order._id,
    rating: numericRating,
    comment: comment || '',
  });

  await recalculateRestaurantRating(order.restaurantId);

  return sendSuccess(res, 201, 'Review submitted successfully', { review });
});

export const getRestaurantReviews = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  const { page = 1, limit = 20 } = req.query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [reviews, total] = await Promise.all([
    Review.find({ restaurantId: restaurant._id })
      .populate('customerId', 'name profileImage')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Review.countDocuments({ restaurantId: restaurant._id }),
  ]);

  return sendSuccess(res, 200, 'Restaurant reviews retrieved successfully', {
    reviews,
    rating: restaurant.rating,
    totalReviews: restaurant.totalReviews,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new AppError('Review not found.', 404);
  }

  const isAuthor = review.customerId.equals(req.user._id);
  const isAdmin = req.user.role === 'admin';
  if (!isAuthor && !isAdmin) {
    throw new AppError('You are not authorized to delete this review.', 403);
  }

  const restaurantId = review.restaurantId;
  await review.deleteOne();
  await recalculateRestaurantRating(restaurantId);

  return sendSuccess(res, 200, 'Review deleted successfully', {});
});
