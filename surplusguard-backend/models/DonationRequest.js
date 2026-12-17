import mongoose from 'mongoose';

const donationRequestSchema = new mongoose.Schema(
  {
    donationId: {
      type: String,
      required: true,
      unique: true,
    },
    foodListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      required: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    ngoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requestedQuantity: {
      type: Number,
      required: [true, 'Requested quantity is required'],
      min: [1, 'Requested quantity must be at least 1'],
    },
    numberOfBeneficiaries: {
      type: Number,
      required: [true, 'Number of beneficiaries is required'],
      min: [1, 'Number of beneficiaries must be at least 1'],
    },
    pickupPreference: {
      type: String,
      enum: ['ngo_pickup', 'restaurant_dropoff', 'flexible'],
      default: 'ngo_pickup',
    },
    requestedPickupTime: {
      type: Date,
    },
    pickupSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickupSlot',
    },
    trackingStatus: {
      type: String,
      enum: ['awaiting_ready', 'ready', 'en_route', 'arrived', 'collected'],
      default: 'awaiting_ready',
    },
    ngoLocation: {
      coordinates: { type: [Number], default: undefined },
      updatedAt: { type: Date },
      sharingConsent: { type: Boolean, default: false },
    },
    trackingEvents: [
      {
        status: { type: String, required: true },
        note: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    contactPerson: {
      type: String,
      required: [true, 'Contact person is required'],
      trim: true,
    },
    contactPhone: {
      type: String,
      required: [true, 'Contact phone is required'],
      trim: true,
    },
    specialInstructions: {
      type: String,
      trim: true,
      default: '',
    },
    pickupCode: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'accepted',
        'rejected',
        'ready_for_pickup',
        'handed_over',
        'completed',
        'cancelled',
        'expired',
      ],
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
    },
    orderedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    approvedAt: {
      type: Date,
    },
    rejectedAt: {
      type: Date,
    },
    scheduledAt: {
      type: Date,
    },
    handedOverAt: {
      type: Date,
    },
    pickedUpAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    cancelledAt: {
      type: Date,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.pickupCode;
        delete ret.__v;
        return ret;
      },
    },
  }
);

donationRequestSchema.index(
  { ngoId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const DonationRequest = mongoose.model('DonationRequest', donationRequestSchema);
export default DonationRequest;
