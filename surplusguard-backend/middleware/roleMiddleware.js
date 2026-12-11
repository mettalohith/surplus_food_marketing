import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler } from '../utils/apiResponse.js';

/**
 * Restrict route access to specified user roles.
 */
export const authorize = (...roles) => {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(`Access denied. Role '${req.user.role}' is not authorized for this resource.`, 403)
      );
    }
    return next();
  };
};

/**
 * Require admin verification for restricted restaurant and NGO marketplace actions.
 */
export const requireVerifiedAccount = asyncHandler(async (req, _res, next) => {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  if (req.user.role === 'restaurant') {
    const restaurant = await Restaurant.findOne({ userId: req.user._id });
    if (!restaurant) {
      throw new AppError('Restaurant profile not found.', 404);
    }
    if (
      !req.user.isVerified ||
      req.user.verificationStatus !== 'verified' ||
      restaurant.verificationStatus !== 'verified'
    ) {
      throw new AppError(
        `Restaurant account verification is ${restaurant.verificationStatus}. Admin approval is required before using this feature.`,
        403
      );
    }
    req.restaurant = restaurant;
    return next();
  }

  if (req.user.role === 'ngo') {
    if (!req.user.isVerified || req.user.verificationStatus !== 'verified') {
      throw new AppError(
        `NGO account verification is ${req.user.verificationStatus}. Admin approval is required before requesting donations.`,
        403
      );
    }
  }

  return next();
});
