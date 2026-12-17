import mongoose from 'mongoose';
import imageMetadataSchema from './imageMetadataSchema.js';

const foodListingSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    foodName: {
      type: String,
      required: [true, 'Food name is required'],
      trim: true,
      maxlength: [150, 'Food name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    foodImage: {
      type: String,
      default: '',
    },
    foodImageMetadata: {
      type: imageMetadataSchema,
      default: undefined,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      lowercase: true,
      enum: [
        'meals',
        'biryani',
        'breakfast',
        'bakery',
        'snacks',
        'desserts',
        'beverages',
        'groceries',
        'other',
      ],
    },
    listingType: {
      type: String,
      enum: ['discounted', 'donation'],
      required: [true, 'Listing type is required'],
      index: true,
    },
    originalPrice: {
      type: Number,
      min: [0, 'Original price cannot be negative'],
      default: 0,
      validate: {
        validator: function (val) {
          if (this.listingType === 'discounted') {
            return typeof val === 'number' && val > 0;
          }
          return true;
        },
        message: 'Discounted listings require an originalPrice greater than 0',
      },
    },
    discountedPrice: {
      type: Number,
      min: [0, 'Discounted price cannot be negative'],
      default: 0,
      validate: {
        validator: function (val) {
          if (this.listingType === 'donation') {
            return val === 0;
          }
          if (this.listingType === 'discounted') {
            return typeof val === 'number' && val >= 0 && val < this.originalPrice;
          }
          return true;
        },
        message:
          'Discounted price must be less than originalPrice for discounted listings, and 0 for donations',
      },
    },
    quantityAvailable: {
      type: Number,
      required: [true, 'Available quantity is required'],
      min: [0, 'Quantity available cannot be negative'],
      validate: {
        validator: function (val) {
          if (this.isNew) {
            return val > 0;
          }
          return val >= 0;
        },
        message: 'Initial quantity must be greater than zero',
      },
    },
    quantityReserved: {
      type: Number,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
    },
    quantityCompleted: {
      type: Number,
      default: 0,
      min: [0, 'Completed quantity cannot be negative'],
    },
    quantityUnit: {
      type: String,
      required: [true, 'Quantity unit is required'],
      trim: true,
      default: 'portions',
      enum: ['portions', 'plates', 'boxes', 'packs', 'kg', 'liters', 'pieces'],
    },
    preparationDateTime: {
      type: Date,
      required: [true, 'Preparation date/time is required'],
    },
    preparedAt: {
      type: Date,
    },
    listedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    pickupStartTime: {
      type: Date,
      required: [true, 'Pickup start time is required'],
    },
    availableFrom: {
      type: Date,
    },
    pickupDeadline: {
      type: Date,
      required: [true, 'Pickup deadline is required'],
      index: true,
      validate: {
        validator: function (val) {
          if (this.isNew && !this.isDemo) {
            return val instanceof Date && val.getTime() > Date.now();
          }
          return val instanceof Date;
        },
        message: 'Pickup deadline must be in the future when publishing',
      },
    },
    expiresAt: {
      type: Date,
      index: true,
    },
    bestBefore: {
      type: Date,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
    storageInstructions: {
      type: String,
      trim: true,
      default: 'Keep refrigerated or consume immediately after pickup.',
    },
    ingredients: {
      type: [String],
      default: [],
    },
    allergens: {
      type: [String],
      default: [],
    },
    foodSafetyDeclaration: {
      declaredByRestaurant: {
        type: Boolean,
        required: [true, 'Explicit restaurant food safety declaration is required'],
        validate: {
          validator: (val) => val === true,
          message: 'Restaurant must explicitly confirm food safety declaration before publishing',
        },
      },
      declarationText: {
        type: String,
        trim: true,
        default: 'Restaurant confirms food was hygienically prepared, stored safely, and fit for consumption within the pickup window.',
      },
      declaredAt: {
        type: Date,
        default: Date.now,
      },
    },
    intendedRecipientType: {
      type: String,
      trim: true,
      default: 'All Verified NGOs & Shelters',
    },
    pickupDeliveryOption: {
      type: String,
      enum: ['ngo_pickup', 'restaurant_delivery', 'flexible'],
      default: 'ngo_pickup',
    },
    isMysteryBox: {
      type: Boolean,
      default: false,
      index: true,
    },
    estimatedContents: {
      type: [String],
      default: [],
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
      },
    },
    status: {
      type: String,
      enum: [
        'available',
        'partially_reserved',
        'reserved',
        'paused',
        'suspended',
        'completed',
        'expired',
        'removed',
      ],
      default: 'available',
      index: true,
    },
    suspendedReason: {
      type: String,
      trim: true,
    },
    suspendedAt: {
      type: Date,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    auditHistory: [
      {
        action: { type: String, required: true },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actorRole: { type: String, default: 'system' },
        summary: { type: String, default: '' },
        changes: { type: mongoose.Schema.Types.Mixed },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    expirationNotified: {
      type: Boolean,
      default: false,
    },
    nearExpiryNotified: {
      type: Boolean,
      default: false,
    },
    removedReason: {
      type: String,
      trim: true,
    },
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

foodListingSchema.index({ location: '2dsphere' });
foodListingSchema.index({ foodName: 'text', description: 'text' });

foodListingSchema.pre('validate', function () {
  if (!this.preparedAt && this.preparationDateTime) {
    this.preparedAt = this.preparationDateTime;
  } else if (!this.preparationDateTime && this.preparedAt) {
    this.preparationDateTime = this.preparedAt;
  }
  if (!this.availableFrom && this.pickupStartTime) {
    this.availableFrom = this.pickupStartTime;
  } else if (!this.pickupStartTime && this.availableFrom) {
    this.pickupStartTime = this.availableFrom;
  }
  if (!this.expiresAt && this.pickupDeadline) {
    this.expiresAt = this.pickupDeadline;
  } else if (!this.pickupDeadline && this.expiresAt) {
    this.pickupDeadline = this.expiresAt;
  }
  if (!this.publishedAt && this.listedAt) {
    this.publishedAt = this.listedAt;
  }
  if (!this.bestBefore && this.pickupDeadline) {
    this.bestBefore = this.pickupDeadline;
  }
  if (!this.isModified('lastUpdatedAt')) {
    this.lastUpdatedAt = new Date();
  }
});

/**
 * Recompute listing status from current quantities and deadline (never auto-extends deadline).
 */
foodListingSchema.methods.syncStatus = function () {
  if (this.status === 'removed' || this.status === 'expired' || this.status === 'suspended') {
    return this.status;
  }
  if (this.pickupDeadline && this.pickupDeadline.getTime() <= Date.now()) {
    this.status = 'expired';
    return this.status;
  }
  if (this.status === 'paused') {
    return this.status;
  }
  if (this.quantityAvailable === 0 && this.quantityReserved === 0 && this.quantityCompleted > 0) {
    this.status = 'completed';
  } else if (this.quantityAvailable === 0 && this.quantityReserved > 0) {
    this.status = 'reserved';
  } else if (this.quantityAvailable > 0 && (this.quantityReserved > 0 || this.quantityCompleted > 0)) {
    this.status = 'partially_reserved';
  } else if (this.quantityAvailable > 0) {
    this.status = 'available';
  }
  return this.status;
};

const FoodListing = mongoose.model('FoodListing', foodListingSchema);
export default FoodListing;
