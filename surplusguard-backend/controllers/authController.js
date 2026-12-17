import crypto from 'crypto';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { clearTokenCookie, generateToken, setTokenCookie } from '../utils/generateToken.js';
import { createNotification } from '../utils/notificationHelper.js';
import { isDemoModeEnabled } from '../utils/demoMode.js';
import { recordActivity } from '../services/activityService.js';

/**
 * Parse GeoJSON Point or [lng, lat] coordinates safely.
 */
export const parseLocation = (locationInput) => {
  if (!locationInput) {
    return { type: 'Point', coordinates: [80.648, 16.5062] };
  }

  let loc = locationInput;
  if (typeof loc === 'string') {
    try {
      loc = JSON.parse(loc);
    } catch {
      return { type: 'Point', coordinates: [80.648, 16.5062] };
    }
  }

  if (Array.isArray(loc) && loc.length === 2) {
    return { type: 'Point', coordinates: [Number(loc[0]), Number(loc[1])] };
  }

  if (loc && Array.isArray(loc.coordinates) && loc.coordinates.length === 2) {
    return {
      type: 'Point',
      coordinates: [Number(loc.coordinates[0]), Number(loc.coordinates[1])],
    };
  }

  if (loc && loc.lng !== undefined && loc.lat !== undefined) {
    return { type: 'Point', coordinates: [Number(loc.lng), Number(loc.lat)] };
  }

  return { type: 'Point', coordinates: [80.648, 16.5062] };
};

export const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    phone,
    password,
    role = 'customer',
    address,
    location,
    // Restaurant fields
    restaurantName,
    restaurantType,
    ownerName,
    foodSafetyLicenseNumber,
    description,
    openingHours,
    // NGO fields
    organizationName,
    organizationType,
    registrationNumber,
    contactPerson,
  } = req.body;

  if (role === 'admin') {
    throw new AppError('Public registration as admin is not permitted.', 403);
  }

  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const parsedLocation = parseLocation(location);
  const demoMode = isDemoModeEnabled();
  const isDemoAutoApprove = (role === 'restaurant' || role === 'ngo') && demoMode;
  const isAutoVerified = role === 'customer' || isDemoAutoApprove;
  const initialVerificationStatus =
    role === 'customer'
      ? 'verified'
      : isDemoAutoApprove
      ? 'demo_verified'
      : 'pending';

  const userPayload = {
    name,
    email: email.toLowerCase(),
    phone,
    password,
    role,
    address,
    location: parsedLocation,
    isVerified: isAutoVerified,
    verificationStatus: initialVerificationStatus,
    ...(demoMode && (role === 'restaurant' || role === 'ngo') ? { isDemo: true } : {}),
  };

  if (role === 'ngo') {
    userPayload.ngoDetails = {
      organizationName,
      organizationType,
      registrationNumber,
      contactPerson,
    };
  }

  const user = await User.create(userPayload);
  let restaurant = null;

  if (role === 'restaurant') {
    try {
      restaurant = await Restaurant.create({
        userId: user._id,
        restaurantName,
        description: description || '',
        restaurantType,
        ownerName,
        address,
        location: parsedLocation,
        phone,
        openingHours: openingHours || '09:00 AM - 10:00 PM',
        foodSafetyLicenseNumber,
        verificationStatus: isDemoAutoApprove ? 'demo_verified' : 'pending',
        isDemo: Boolean(demoMode),
        ...(isDemoAutoApprove
          ? {
              verificationNotes:
                'Auto-approved via Demo Mode (prototype FSSAI format validation only).',
            }
          : {}),
      });
    } catch (err) {
      await User.findByIdAndDelete(user._id);
      throw err;
    }
  }

  const token = generateToken(user);
  setTokenCookie(res, token, req);

  await recordActivity({
    entityType: restaurant ? 'restaurant' : user.role === 'ngo' ? 'ngo' : 'user',
    entityId: restaurant ? restaurant._id : user._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'user.registered',
    description: `${user.role} account registered (${user.verificationStatus})`,
    newStatus: user.verificationStatus,
    isDemo: Boolean(user.isDemo),
  });

  return sendSuccess(
    res,
    201,
    isDemoAutoApprove
      ? 'Registration successful. Account enabled in Demo Mode.'
      : isAutoVerified
      ? 'Registration successful'
      : 'Registration successful. Account is pending admin verification.',
    {
      user: user.toJSON(),
      restaurant,
      token,
      demoMode,
    }
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.accountStatus !== 'active') {
    throw new AppError(`Your account is ${user.accountStatus}. Please contact support.`, 403);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  let restaurant = null;
  if (user.role === 'restaurant') {
    restaurant = await Restaurant.findOne({ userId: user._id });
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  await recordActivity({
    entityType: restaurant ? 'restaurant' : user.role === 'ngo' ? 'ngo' : 'user',
    entityId: restaurant ? restaurant._id : user._id,
    actorId: user._id,
    actorRole: user.role,
    action: 'user.login',
    description: `${user.name} signed in as ${user.role}`,
    isDemo: Boolean(user.isDemo),
  });

  const token = generateToken(user);
  setTokenCookie(res, token, req);

  return sendSuccess(res, 200, 'Login successful', {
    user: user.toJSON(),
    restaurant,
    token,
    demoMode: isDemoModeEnabled(),
  });
});

export const logout = asyncHandler(async (req, res) => {
  clearTokenCookie(res, req);

  return sendSuccess(res, 200, 'Logged out successfully', {});
});

export const getMe = asyncHandler(async (req, res) => {
  let restaurant = null;
  if (req.user.role === 'restaurant') {
    restaurant = await Restaurant.findOne({ userId: req.user._id });
  }

  return sendSuccess(res, 200, 'Current user retrieved', {
    user: req.user.toJSON(),
    restaurant,
    demoMode: isDemoModeEnabled(),
  });
});

export const refreshSession = asyncHandler(async (req, res) => {
  const token = generateToken(req.user);
  setTokenCookie(res, token, req);

  return sendSuccess(res, 200, 'Session token refreshed', {
    token,
    user: req.user.toJSON(),
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });

  // Return generic message so email enumeration is prevented
  if (!user) {
    return sendSuccess(
      res,
      200,
      'If an account with that email exists, password reset instructions have been generated.',
      {}
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  await createNotification({
    userId: user._id,
    title: 'Password Reset Requested',
    message: 'A password reset was requested for your SurplusGuard account.',
    type: 'system',
  });

  const data = {};
  if (process.env.NODE_ENV !== 'production') {
    data.devResetToken = rawToken;
  }

  return sendSuccess(
    res,
    200,
    'If an account with that email exists, password reset instructions have been generated.',
    data
  );
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordToken +resetPasswordExpires');

  if (!user) {
    throw new AppError('Password reset token is invalid or has expired.', 400);
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  return sendSuccess(res, 200, 'Password has been reset successfully.', {});
});
