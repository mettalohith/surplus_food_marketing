import jwt from 'jsonwebtoken';

/**
 * Generate a signed JWT access token for the given user.
 */
export const generateToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }

  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion || 0,
    },
    secret,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );
};

/**
 * Compute consistent HTTP-only cookie attributes for login and logout.
 */
export const getTokenCookieOptions = (req) => {
  const isProd = process.env.NODE_ENV === 'production';
  const isHttps =
    Boolean(process.env.VERCEL) ||
    Boolean(req?.secure) ||
    req?.headers?.['x-forwarded-proto'] === 'https' ||
    (isProd && (process.env.CLIENT_URL || '').startsWith('https://'));

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
  };
};

/**
 * Attach JWT token as an HTTP-only cookie.
 */
export const setTokenCookie = (res, token, req = null) => {
  res.cookie('token', token, {
    ...getTokenCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

/**
 * Clear JWT auth cookie using matching attributes.
 */
export const clearTokenCookie = (res, req = null) => {
  res.cookie('token', '', {
    ...getTokenCookieOptions(req),
    expires: new Date(0),
  });
};
