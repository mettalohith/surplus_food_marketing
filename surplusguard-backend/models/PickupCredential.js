import crypto from 'crypto';
import mongoose from 'mongoose';

const pickupCredentialSchema = new mongoose.Schema(
  {
    credentialType: {
      type: String,
      enum: ['order', 'donation', 'group_order'],
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      index: true,
    },
    donationRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DonationRequest',
      index: true,
    },
    groupOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroupOrder',
      index: true,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    codeHash: {
      type: String,
      required: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    failedAttempts: {
      type: Number,
      default: 0,
    },
    lockedUntil: {
      type: Date,
    },
    usedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.codeHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const hashPickupOtp = (rawOtp) => {
  const pepper = process.env.JWT_SECRET || 'surplusguard-pickup-pepper';
  return crypto.createHmac('sha256', pepper).update(String(rawOtp || '').trim()).digest('hex');
};

pickupCredentialSchema.statics.verifyCodeDigest = function (rawOtp, storedHash) {
  if (!rawOtp || !storedHash) return false;
  const candidate = Buffer.from(hashPickupOtp(rawOtp), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
};

const PickupCredential = mongoose.model('PickupCredential', pickupCredentialSchema);
export default PickupCredential;
