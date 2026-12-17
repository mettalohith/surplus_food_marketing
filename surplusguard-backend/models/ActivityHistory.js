import mongoose from 'mongoose';

const activityHistorySchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      required: true,
      trim: true,
      enum: ['user', 'restaurant', 'ngo', 'food', 'order', 'donation', 'complaint', 'system'],
      index: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    actorRole: {
      type: String,
      enum: ['customer', 'restaurant', 'ngo', 'admin', 'system'],
      default: 'system',
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    previousStatus: {
      type: String,
      trim: true,
      default: '',
    },
    newStatus: {
      type: String,
      trim: true,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

activityHistorySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
activityHistorySchema.index({ actorId: 1, createdAt: -1 });
activityHistorySchema.index({ createdAt: -1 });

const ActivityHistory = mongoose.model('ActivityHistory', activityHistorySchema);

export default ActivityHistory;
