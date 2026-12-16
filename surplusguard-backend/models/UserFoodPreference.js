import mongoose from 'mongoose';

const userFoodPreferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    dietaryPreference: {
      type: String,
      enum: ['all', 'veg', 'non_veg'],
      default: 'all',
    },
    maxBudget: {
      type: Number,
      min: 0,
      default: null,
    },
    preferredCategories: {
      type: [String],
      default: [],
    },
    maxDistanceKm: {
      type: Number,
      min: 1,
      max: 100,
      default: 15,
    },
    preferredLanguage: {
      type: String,
      enum: ['en', 'te', 'hi'],
      default: 'en',
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

const UserFoodPreference = mongoose.model('UserFoodPreference', userFoodPreferenceSchema);
export default UserFoodPreference;
