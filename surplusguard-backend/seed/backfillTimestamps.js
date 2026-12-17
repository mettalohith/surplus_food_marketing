import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import ActivityHistory from '../models/ActivityHistory.js';
import { buildDemoFoodSchedule } from '../utils/demoTimestamps.js';

/**
 * Non-destructive idempotent backfill:
 * - Never deletes or resets any collections or admin/non-demo records.
 * - Assigns realistic staggered Asia/Kolkata schedules to existing `isDemo: true` listings.
 * - Populates missing lifecycle timestamp aliases (`requestedAt`, `approvedAt`, `scheduledAt`, etc.).
 */
export const backfillTimestamps = async () => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  const demoListings = await FoodListing.find({ isDemo: true }).sort({ createdAt: 1 });
  let updatedListings = 0;

  for (let i = 0; i < demoListings.length; i += 1) {
    const listing = demoListings[i];
    const isExpired = listing.status === 'expired';
    const sched = buildDemoFoodSchedule({
      foodName: listing.foodName,
      category: listing.category,
      index: i,
      isExpiredSample: isExpired,
    });

    await FoodListing.updateOne(
      { _id: listing._id },
      {
        $set: {
          preparedAt: sched.preparedAt,
          preparationDateTime: sched.preparationDateTime,
          listedAt: sched.listedAt,
          publishedAt: sched.publishedAt,
          availableFrom: sched.availableFrom,
          pickupStartTime: sched.pickupStartTime,
          pickupDeadline: sched.pickupDeadline,
          expiresAt: sched.expiresAt,
          bestBefore: sched.bestBefore,
          lastUpdatedAt: sched.lastUpdatedAt,
        },
      }
    );
    updatedListings += 1;
  }

  const orders = await Order.find({});
  let updatedOrders = 0;
  for (const o of orders) {
    const base = o.orderedAt || o.createdAt || new Date();
    const set = {
      requestedAt: o.requestedAt || base,
      scheduledAt: o.scheduledAt || o.pickupTime || base,
    };
    if (['confirmed', 'ready_for_pickup', 'completed'].includes(o.orderStatus) && !o.approvedAt) {
      set.approvedAt = new Date(new Date(base).getTime() + 10 * 60000);
    }
    if (o.orderStatus === 'rejected' && !o.rejectedAt) {
      set.rejectedAt = o.updatedAt || base;
    }
    if (o.orderStatus === 'cancelled' && !o.cancelledAt) {
      set.cancelledAt = o.updatedAt || base;
    }
    await Order.updateOne({ _id: o._id }, { $set: set });
    updatedOrders += 1;
  }

  const donations = await DonationRequest.find({});
  let updatedDonations = 0;
  for (const d of donations) {
    const base = d.orderedAt || d.createdAt || new Date();
    const set = {
      requestedAt: d.requestedAt || base,
      scheduledAt: d.scheduledAt || d.requestedPickupTime || base,
    };
    if (['accepted', 'ready_for_pickup', 'handed_over', 'completed'].includes(d.status) && !d.approvedAt) {
      set.approvedAt = new Date(new Date(base).getTime() + 12 * 60000);
    }
    if (['handed_over', 'completed'].includes(d.status) && !d.handedOverAt) {
      set.handedOverAt = new Date(new Date(base).getTime() + 45 * 60000);
    }
    if (d.status === 'rejected' && !d.rejectedAt) {
      set.rejectedAt = d.updatedAt || base;
    }
    if (d.status === 'cancelled' && !d.cancelledAt) {
      set.cancelledAt = d.updatedAt || base;
    }
    await DonationRequest.updateOne({ _id: d._id }, { $set: set });
    updatedDonations += 1;
  }

  // Ensure initial ActivityHistory records exist for demo orders & donations if empty
  const existingActivities = await ActivityHistory.countDocuments({});
  let seededActivities = 0;
  if (existingActivities === 0) {
    const docs = [];
    for (const o of orders.slice(0, 20)) {
      docs.push({
        entityType: 'order',
        entityId: o._id,
        actorId: o.customerId,
        actorRole: 'customer',
        action: `order.${o.orderStatus}`,
        description: `Order ${o.orderId} (${o.orderStatus})`,
        newStatus: o.orderStatus,
        isDemo: Boolean(o.isDemo),
        createdAt: o.completedAt || o.approvedAt || o.orderedAt || new Date(),
      });
    }
    for (const d of donations.slice(0, 18)) {
      docs.push({
        entityType: 'donation',
        entityId: d._id,
        actorId: d.ngoId,
        actorRole: 'ngo',
        action: `donation.${d.status}`,
        description: `Donation request ${d.donationId} (${d.status})`,
        newStatus: d.status,
        isDemo: Boolean(d.isDemo),
        createdAt: d.completedAt || d.handedOverAt || d.approvedAt || d.orderedAt || new Date(),
      });
    }
    if (docs.length > 0) {
      await ActivityHistory.insertMany(docs);
      seededActivities = docs.length;
    }
  }

  return { updatedListings, updatedOrders, updatedDonations, seededActivities };
};

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/seed/backfillTimestamps.js')) {
  import('dotenv/config')
    .then(() => backfillTimestamps())
    .then(async (res) => {
      console.log('Non-destructive timestamp backfill completed:', res);
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Timestamp backfill failed:', err);
      process.exit(1);
    });
}
