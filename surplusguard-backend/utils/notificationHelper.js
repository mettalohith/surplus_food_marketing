import Notification from '../models/Notification.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import Payment from '../models/Payment.js';
import PickupSlot from '../models/PickupSlot.js';

const realtimeSubscribers = [];

/**
 * Register an optional real-time transport callback (e.g. Socket.IO emitter).
 */
export const registerRealtimeNotifier = (callback) => {
  if (typeof callback === 'function') {
    realtimeSubscribers.push(callback);
  }
};

/**
 * Create a persistent MongoDB notification and optionally invoke in-process realtime listeners.
 * Core application notifications never depend on SMTP or third-party email services.
 */
export const createNotification = async ({
  userId,
  title,
  message,
  type = 'system',
  relatedId = undefined,
  relatedModel = undefined,
}) => {
  if (!userId) return null;

  const notification = await Notification.create({
    userId,
    title,
    message,
    type,
    relatedId,
    relatedModel,
  });

  // Extensible hook for Socket.IO / browser push subscribers
  for (const subscriber of realtimeSubscribers) {
    try {
      subscriber(notification);
    } catch {
      // Real-time failure must never block core API flow
    }
  }

  return notification;
};

/**
 * Check for expired and near-expiry food listings:
 * - Marks past-deadline listings as 'expired' (never extends safe-use deadline).
 * - Notifies restaurants about unclaimed expired quantities.
 * - Notifies restaurants when listings are within 60 minutes of pickupDeadline.
 */
export const processListingExpirations = async () => {
  const now = new Date();
  const nearDeadlineCutoff = new Date(now.getTime() + 60 * 60 * 1000);

  // 1. Expire listings whose pickupDeadline has passed
  const expiredCandidates = await FoodListing.find({
    status: { $in: ['available', 'partially_reserved', 'reserved'] },
    pickupDeadline: { $lte: now },
  });

  for (const listing of expiredCandidates) {
    listing.status = 'expired';
    if (!listing.expirationNotified && listing.quantityAvailable > 0) {
      const restaurant = await Restaurant.findById(listing.restaurantId).select('userId restaurantName');
      if (restaurant?.userId) {
        await createNotification({
          userId: restaurant.userId,
          title: 'Food listing expired',
          message: `Your listing "${listing.foodName}" has passed its pickup deadline with ${listing.quantityAvailable} ${listing.quantityUnit} unclaimed.`,
          type: 'listing_expired',
          relatedId: listing._id,
          relatedModel: 'FoodListing',
        });
      }
      listing.expirationNotified = true;
    }
    await listing.save();
  }

  // 2. Notify restaurants about listings nearing pickup deadline (within 60 mins)
  const nearExpiryListings = await FoodListing.find({
    status: { $in: ['available', 'partially_reserved'] },
    quantityAvailable: { $gt: 0 },
    nearExpiryNotified: false,
    pickupDeadline: { $gt: now, $lte: nearDeadlineCutoff },
  });

  for (const listing of nearExpiryListings) {
    const restaurant = await Restaurant.findById(listing.restaurantId).select('userId');
    if (restaurant?.userId) {
      await createNotification({
        userId: restaurant.userId,
        title: 'Listing nearing pickup deadline',
        message: `Your listing "${listing.foodName}" has ${listing.quantityAvailable} ${listing.quantityUnit} remaining and expires at ${listing.pickupDeadline.toISOString()}.`,
        type: 'listing_nearing_deadline',
        relatedId: listing._id,
        relatedModel: 'FoodListing',
      });
    }
    listing.nearExpiryNotified = true;
    await listing.save();
  }

  // 3. Expire uncollected reservations (orders and donations) whose listing has expired
  const allExpiredListingIds = await FoodListing.find({
    status: 'expired',
  }).distinct('_id');

  let expiredReservationsCount = 0;
  if (allExpiredListingIds.length > 0) {
    const expiredOrders = await Order.find({
      orderStatus: { $in: ['pending', 'confirmed', 'ready_for_pickup'] },
      'items.foodListingId': { $in: allExpiredListingIds },
    });

    for (const order of expiredOrders) {
      order.orderStatus = 'expired';
      order.cancellationReason = 'Reservation expired after listing pickup deadline';
      if (order.paymentStatus === 'paid') {
        order.paymentStatus = 'refunded';
        await Payment.updateMany(
          { orderId: order._id, paymentStatus: 'paid' },
          { paymentStatus: 'refunded' }
        );
      } else if (order.paymentStatus === 'pending') {
        order.paymentStatus = 'cancelled';
        await Payment.updateMany(
          { orderId: order._id, paymentStatus: 'pending' },
          { paymentStatus: 'cancelled' }
        );
      }
      if (order.pickupSlotId) {
        await PickupSlot.findOneAndUpdate(
          { _id: order.pickupSlotId, bookedCount: { $gte: 1 } },
          { $inc: { bookedCount: -1 } }
        );
      }
      await order.save();
      expiredReservationsCount += 1;
    }

    const expiredDonations = await DonationRequest.find({
      status: { $in: ['pending', 'accepted', 'ready_for_pickup'] },
      foodListingId: { $in: allExpiredListingIds },
    });

    for (const donation of expiredDonations) {
      donation.status = 'expired';
      donation.cancellationReason = 'Donation reservation expired after listing pickup deadline';
      if (donation.pickupSlotId) {
        await PickupSlot.findOneAndUpdate(
          { _id: donation.pickupSlotId, bookedCount: { $gte: 1 } },
          { $inc: { bookedCount: -1 } }
        );
      }
      await donation.save();
      expiredReservationsCount += 1;
    }
  }

  return {
    expiredCount: expiredCandidates.length,
    nearExpiryNotifiedCount: nearExpiryListings.length,
    expiredReservationsCount,
  };
};
