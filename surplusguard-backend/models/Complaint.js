import mongoose from 'mongoose';
import imageMetadataSchema from './imageMetadataSchema.js';

const complaintSchema = new mongoose.Schema(
  {
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    relatedOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
    },
    relatedListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
    },
    relatedDonationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DonationRequest',
    },
    category: {
      type: String,
      enum: [
        'food_quality',
        'hygiene',
        'incorrect_quantity',
        'incorrect_info',
        'restaurant_behavior',
        'ngo_behavior',
        'missed_pickup',
        'pickup_issue',
        'no_show',
        'fraud',
        'other',
      ],
      required: [true, 'Complaint category is required'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    evidenceImages: {
      type: [String],
      default: [],
    },
    evidenceImageMetadata: {
      type: [imageMetadataSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved', 'dismissed'],
      default: 'open',
      index: true,
    },
    adminResponse: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
    investigationNotes: [
      {
        note: { type: String, required: true },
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

const Complaint = mongoose.model('Complaint', complaintSchema);
export default Complaint;
