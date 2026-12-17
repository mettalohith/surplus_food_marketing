import mongoose from 'mongoose';
import imageMetadataSchema from './imageMetadataSchema.js';

const restaurantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    restaurantName: {
      type: String,
      required: [true, 'Restaurant name is required'],
      trim: true,
      maxlength: [150, 'Restaurant name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    restaurantType: {
      type: String,
      enum: ['restaurant', 'bakery', 'hotel', 'canteen', 'cafe', 'catering', 'other'],
      required: [true, 'Restaurant type is required'],
    },
    ownerName: {
      type: String,
      required: [true, 'Owner name is required'],
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: [80.648, 16.5062],
        validate: {
          validator: function (coords) {
            if (!Array.isArray(coords) || coords.length !== 2) return false;
            const [lng, lat] = coords;
            return (
              typeof lng === 'number' &&
              typeof lat === 'number' &&
              lng >= -180 &&
              lng <= 180 &&
              lat >= -90 &&
              lat <= 90
            );
          },
          message: 'Location coordinates must be [longitude, latitude]',
        },
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    openingHours: {
      type: String,
      trim: true,
      default: '09:00 AM - 10:00 PM',
    },
    foodSafetyLicenseNumber: {
      type: String,
      required: [true, 'Food safety license number is required'],
      trim: true,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'demo_verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verificationNotes: {
      type: String,
      trim: true,
    },
    approvedAt: {
      type: Date,
    },
    rejectedAt: {
      type: Date,
    },
    documents: {
      type: [String],
      default: [],
    },
    profileImage: {
      type: String,
      default: '',
    },
    profileImageMetadata: {
      type: imageMetadataSchema,
      default: undefined,
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
    violationCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    violationHistory: [
      {
        action: { type: String, required: true },
        reason: { type: String, default: '' },
        listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodListing' },
        complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

restaurantSchema.index({ location: '2dsphere' });

const Restaurant = mongoose.model('Restaurant', restaurantSchema);
export default Restaurant;
