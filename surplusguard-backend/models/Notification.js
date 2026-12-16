import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        'order_new',
        'order_accepted',
        'order_rejected',
        'order_ready',
        'order_completed',
        'order_cancelled',
        'donation_new',
        'donation_accepted',
        'donation_rejected',
        'donation_ready',
        'donation_completed',
        'donation_cancelled',
        'listing_nearing_deadline',
        'listing_expired',
        'verification_approved',
        'verification_rejected',
        'complaint_resolved',
        'system',
      ],
      default: 'system',
    },
    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    relatedModel: {
      type: String,
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
