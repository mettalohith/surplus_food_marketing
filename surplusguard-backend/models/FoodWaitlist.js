import mongoose from 'mongoose';

const foodWaitlistSchema = new mongoose.Schema(
  {
    foodListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requestedQuantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    status: {
      type: String,
      enum: ['waiting', 'offered', 'claimed', 'expired', 'cancelled'],
      default: 'waiting',
      index: true,
    },
    offerExpiresAt: {
      type: Date,
    },
    notifiedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

foodWaitlistSchema.index({ foodListingId: 1, status: 1, createdAt: 1 });

const FoodWaitlist = mongoose.model('FoodWaitlist', foodWaitlistSchema);
export default FoodWaitlist;
