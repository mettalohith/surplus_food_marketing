import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    foodListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      required: true,
    },
    foodNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    originalUnitPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    pickupTime: {
      type: Date,
    },
    pickupSlotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickupSlot',
    },
    pickupCode: {
      type: String,
      required: true,
      select: false,
    },
    paymentMethod: {
      type: String,
      enum: ['pay_at_pickup', 'cash_on_pickup', 'upi_on_pickup'],
      default: 'pay_at_pickup',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'cancelled', 'refunded'],
      default: 'pending',
    },
    paymentConfirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    paymentConfirmedAt: {
      type: Date,
    },
    paymentAuditHistory: {
      type: [
        {
          status: { type: String, enum: ['pending', 'paid', 'cancelled', 'refunded'], required: true },
          method: { type: String, default: 'pay_at_pickup' },
          note: { type: String, default: '' },
          actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          actorRole: { type: String, default: 'system' },
          timestamp: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    orderStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'ready_for_pickup', 'completed', 'cancelled', 'rejected', 'expired'],
      default: 'pending',
      index: true,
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

orderSchema.index(
  { customerId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const Order = mongoose.model('Order', orderSchema);
export default Order;
