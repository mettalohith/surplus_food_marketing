import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AppError, asyncHandler } from '../utils/apiResponse.js';

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  if (req.cookies && req.cookies.token) {
    return req.cookies.token;
  }
  return null;
};

/**
 * Require a valid JWT token and active user account.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401, null, 'AUTH_TOKEN_INVALID');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError('Invalid or expired authentication token.', 401, null, 'AUTH_TOKEN_INVALID');
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw new AppError('User belonging to this token no longer exists.', 401, null, 'AUTH_TOKEN_INVALID');
  }

  if (user.accountStatus !== 'active') {
    throw new AppError(`Your account is currently ${user.accountStatus}.`, 403, null, 'AUTH_FORBIDDEN');
  }

  if ((decoded.tv ?? 0) !== (user.tokenVersion || 0)) {
    throw new AppError(
      'Session has expired due to security update. Please log in again.',
      401,
      null,
      'AUTH_TOKEN_INVALID'
    );
  }

  req.user = user;
  next();
});

/**
 * Attach req.user if a valid token is supplied; continue anonymously otherwise.
 */
export const optionalAuth = async (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (token && process.env.JWT_SECRET) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (
        user &&
        user.accountStatus === 'active' &&
        (decoded.tv ?? 0) === (user.tokenVersion || 0)
      ) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid optional tokens
  }
  next();
};
