import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import imageMetadataSchema from './imageMetadataSchema.js';

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      default: [80.648, 16.5062], // [longitude, latitude] - Vijayawada default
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
  { _id: false }
);

const ngoDetailsSchema = new mongoose.Schema(
  {
    organizationName: { type: String, trim: true },
    organizationType: {
      type: String,
      enum: ['ngo', 'orphanage', 'shelter', 'community_kitchen', 'charity', 'other'],
    },
    registrationNumber: { type: String, trim: true },
    contactPerson: { type: String, trim: true },
    description: { type: String, trim: true, default: '' },
    documents: { type: [String], default: [] },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: ['customer', 'restaurant', 'ngo', 'admin'],
      default: 'customer',
      index: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    location: {
      type: geoPointSchema,
      default: () => ({ type: 'Point', coordinates: [80.648, 16.5062] }),
    },
    profileImage: {
      type: String,
      default: '',
    },
    profileImageMetadata: {
      type: imageMetadataSchema,
      default: undefined,
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deactivated'],
      default: 'active',
    },
    isVerified: {
      type: Boolean,
      default: function () {
        return this.role === 'customer' || this.role === 'admin';
      },
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'under_review', 'verified', 'demo_verified', 'rejected', 'suspended'],
      default: function () {
        return this.role === 'customer' || this.role === 'admin' ? 'verified' : 'pending';
      },
      index: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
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
    lastLoginAt: {
      type: Date,
    },
    ngoDetails: {
      type: ngoDetailsSchema,
      default: undefined,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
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
        delete ret.password;
        delete ret.resetPasswordToken;
        delete ret.resetPasswordExpires;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ location: '2dsphere' });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;
