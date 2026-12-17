import jwt from 'jsonwebtoken';
import PickupCredential, { hashPickupOtp } from '../models/PickupCredential.js';
import { AppError } from '../utils/apiResponse.js';

const MAX_FAILED_OTP_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000;

export const createPickupCredentialRecord = async (
  {
    credentialType,
    orderId,
    donationRequestId,
    groupOrderId,
    ownerUserId,
    restaurantId,
    rawOtp,
    expiresAt,
  },
  session = null
) => {
  const safeExpiry =
    expiresAt && new Date(expiresAt) > new Date()
      ? new Date(expiresAt)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);

  const [cred] = await PickupCredential.create(
    [
      {
        credentialType,
        ...(orderId ? { orderId } : {}),
        ...(donationRequestId ? { donationRequestId } : {}),
        ...(groupOrderId ? { groupOrderId } : {}),
        ownerUserId,
        restaurantId,
        codeHash: hashPickupOtp(rawOtp),
        expiresAt: safeExpiry,
        failedAttempts: 0,
      },
    ],
    { session }
  );

  return cred;
};

export const signShortLivedPickupToken = ({ credentialType, entityId, ownerUserId }) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  return jwt.sign(
    {
      purpose: 'pickup_pass',
      credentialType,
      entityId: String(entityId),
      sub: String(ownerUserId),
    },
    secret,
    { expiresIn: '10m' }
  );
};

export const verifyAndBurnPickupCredential = async ({
  credentialType,
  entityId,
  providedOtp,
  legacyPlainOtp,
  session = null,
}) => {
  const filter =
    credentialType === 'order'
      ? { credentialType: 'order', orderId: entityId }
      : credentialType === 'donation'
        ? { credentialType: 'donation', donationRequestId: entityId }
        : { credentialType: 'group_order', groupOrderId: entityId };

  const cred = await PickupCredential.findOne(filter).select('+codeHash').session(session);
  const trimmedProvided = String(providedOtp || '').trim();

  if (!cred) {
    // Backwards compatibility for records seeded without a companion PickupCredential doc
    if (legacyPlainOtp && trimmedProvided === String(legacyPlainOtp).trim()) {
      return { verified: true, legacyFallback: true };
    }
    throw new AppError('Invalid pickup verification code.', 400);
  }

  const now = new Date();
  if (cred.usedAt) {
    throw new AppError('Pickup credential has already been used and cannot be reused.', 409);
  }

  if (cred.lockedUntil && cred.lockedUntil > now) {
    const minutesLeft = Math.ceil((cred.lockedUntil.getTime() - now.getTime()) / 60000);
    throw new AppError(
      `Too many failed OTP attempts. Verification locked for ${minutesLeft} minute(s).`,
      429
    );
  }

  if (cred.expiresAt && cred.expiresAt <= now) {
    throw new AppError('Pickup verification credential has expired.', 400);
  }

  const isMatch = PickupCredential.verifyCodeDigest(trimmedProvided, cred.codeHash);
  if (!isMatch) {
    const nextAttempts = (cred.failedAttempts || 0) + 1;
    const update = { $set: { failedAttempts: nextAttempts } };
    if (nextAttempts >= MAX_FAILED_OTP_ATTEMPTS) {
      update.$set.lockedUntil = new Date(Date.now() + OTP_LOCKOUT_MS);
    }
    await PickupCredential.findByIdAndUpdate(cred._id, update);
    if (nextAttempts >= MAX_FAILED_OTP_ATTEMPTS) {
      throw new AppError(
        'Too many invalid OTP attempts. Pickup verification locked for 15 minutes.',
        429
      );
    }
    throw new AppError('Invalid pickup verification code.', 400);
  }

  const burned = await PickupCredential.findOneAndUpdate(
    { _id: cred._id, usedAt: { $exists: false } },
    { $set: { usedAt: now } },
    { new: true, session }
  );

  // If usedAt was initialized to null rather than omitted, match $eq: null cleanly
  if (!burned) {
    const burnedNull = await PickupCredential.findOneAndUpdate(
      { _id: cred._id, usedAt: null },
      { $set: { usedAt: now } },
      { new: true, session }
    );
    if (!burnedNull) {
      throw new AppError('Pickup credential has already been used.', 409);
    }
  }

  return { verified: true, credentialId: cred._id };
};
