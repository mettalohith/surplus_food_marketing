import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleContext: {
      type: String,
      enum: ['customer', 'restaurant', 'ngo', 'admin', 'guest'],
      default: 'customer',
    },
    mode: {
      type: String,
      enum: ['assistant', 'food_safety_advisor'],
      default: 'assistant',
    },
    title: {
      type: String,
      trim: true,
      default: 'SurplusGuard AI Chat',
    },
    language: {
      type: String,
      enum: ['en', 'te', 'hi'],
      default: 'en',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

conversationSchema.index({ userId: 1, lastMessageAt: -1 });

const Conversation = mongoose.model('Conversation', conversationSchema);
export default Conversation;
