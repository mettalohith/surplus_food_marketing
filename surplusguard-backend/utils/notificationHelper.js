import nodemailer from 'nodemailer';
import Notification from '../models/Notification.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';

const realtimeSubscribers = [];

/**
 * Register an optional real-time transport callback (e.g. Socket.IO emitter).
 */
export const registerRealtimeNotifier = (callback) => {
  if (typeof callback === 'function') {
    realtimeSubscribers.push(callback);
  }
};

const isEmailConfigured = () => {
  return Boolean(
    process.env.EMAIL_HOST &&
      process.env.EMAIL_PORT &&
      process.env.EMAIL_USER &&
      process.env.EMAIL_PASSWORD
  );
};

const createTransporter = () => {
  if (!isEmailConfigured()) return null;
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT),
    secure: Number(process.env.EMAIL_PORT) === 465,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });
};

/**
 * Create a persistent database notification and optionally dispatch email/realtime hooks.
 */
export const createNotification = async ({
  userId,
  title,
  message,
  type = 'system',
  relatedId = undefined,
  relatedModel = undefined,
  emailTo = null,
  sendEmail = false,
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

  // Optional email dispatch when SMTP credentials are configured
  if (sendEmail && emailTo && isEmailConfigured()) {
    try {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: emailTo,
        subject: `[SurplusGuard] ${title}`,
        text: message,
      });
    } catch {
      // Email failure must never break database-backed notifications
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

  return {
    expiredCount: expiredCandidates.length,
    nearExpiryNotifiedCount: nearExpiryListings.length,
  };
};
