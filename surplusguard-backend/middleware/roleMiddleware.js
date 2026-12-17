import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler } from '../utils/apiResponse.js';
import {
  isDemoModeEnabled,
  isNgoAllowedInActiveMode,
  isRestaurantAllowedInActiveMode,
} from '../utils/demoMode.js';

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
        new AppError(
          `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
          403,
          null,
          'AUTH_FORBIDDEN'
        )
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
    if (!isRestaurantAllowedInActiveMode(restaurant.verificationStatus)) {
      const message =
        restaurant.verificationStatus === 'demo_verified' && !isDemoModeEnabled()
          ? 'Demo Verified restaurant accounts cannot publish or manage live listings while DEMO_MODE is disabled. Admin verification is required.'
          : `Restaurant account verification is ${restaurant.verificationStatus}. Admin approval is required before using this feature.`;
      throw new AppError(message, 403);
    }
    if (
      req.user.verificationStatus === 'rejected' ||
      req.user.verificationStatus === 'suspended' ||
      !isRestaurantAllowedInActiveMode(req.user.verificationStatus) ||
      (!isDemoModeEnabled() && !req.user.isVerified)
    ) {
      throw new AppError(
        `Restaurant account verification is ${req.user.verificationStatus}. Admin approval is required before using this feature.`,
        403
      );
    }
    req.restaurant = restaurant;
    return next();
  }

  if (req.user.role === 'ngo') {
    if (
      req.user.verificationStatus === 'rejected' ||
      req.user.verificationStatus === 'suspended' ||
      !isNgoAllowedInActiveMode(req.user.verificationStatus) ||
      (!isDemoModeEnabled() && !req.user.isVerified)
    ) {
      const msg =
        req.user.verificationStatus === 'demo_verified' && !isDemoModeEnabled()
          ? 'Demo Verified NGO accounts require administrator verification when DEMO_MODE is disabled.'
          : `NGO account verification is ${req.user.verificationStatus}. Admin approval is required before requesting donations.`;
      throw new AppError(msg, 403);
    }
  }

  return next();
});
