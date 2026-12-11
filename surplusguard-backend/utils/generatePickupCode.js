import crypto from 'crypto';

/**
 * Generate a 6-digit numeric OTP pickup verification code.
 */
export const generatePickupCode = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Generate a readable unique business identifier (e.g. ORD-20261211-A1B2C3).
 */
export const generateBusinessId = (prefix = 'SG') => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
};
