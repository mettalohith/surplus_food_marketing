import FoodWaitlist from '../models/FoodWaitlist.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import { runInTransaction } from '../config/db.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';

const WAITLIST_OFFER_MINUTES = 15;

/**
 * Offer newly released listing quantity to the next waiting customer on the waitlist.
 */
export const offerWaitlistOnRelease = async (foodListingId) => {
  const listing = await FoodListing.findById(foodListingId);
  if (
    !listing ||
    listing.listingType !== 'discounted' ||
    listing.pickupDeadline <= new Date() ||
    listing.quantityAvailable <= 0
  ) {
    return null;
  }

  // Expire any stale waitlist offers for this listing first
  await FoodWaitlist.updateMany(
    {
      foodListingId,
      status: 'offered',
      offerExpiresAt: { $lte: new Date() },
    },
    { $set: { status: 'expired' } }
  );

  const nextEntry = await FoodWaitlist.findOne({
    foodListingId,
    status: 'waiting',
    requestedQuantity: { $lte: listing.quantityAvailable },
  }).sort({ createdAt: 1 });

  if (!nextEntry) return null;

  nextEntry.status = 'offered';
  nextEntry.notifiedAt = new Date();
  nextEntry.offerExpiresAt = new Date(Date.now() + WAITLIST_OFFER_MINUTES * 60 * 1000);
  await nextEntry.save();

  await createNotification({
    userId: nextEntry.customerId,
    title: 'Waitlist Spot Available!',
    message: `"${listing.foodName}" now has ${listing.quantityAvailable} ${listing.quantityUnit} available. Claim within ${WAITLIST_OFFER_MINUTES} minutes!`,
    type: 'system',
    relatedId: nextEntry._id,
    relatedModel: 'FoodWaitlist',
  });

  return nextEntry;
};

export const joinWaitlist = asyncHandler(async (req, res) => {
  await processListingExpirations();
  const { foodListingId, requestedQuantity = 1 } = req.body;
  const qty = Number(requestedQuantity);

  if (!foodListingId || Number.isNaN(qty) || qty < 1) {
    throw new AppError('Valid foodListingId and requestedQuantity >= 1 are required.', 400);
  }

  const listing = await FoodListing.findById(foodListingId);
  if (!listing) throw new AppError('Food listing not found.', 404);
  if (listing.listingType !== 'discounted') {
    throw new AppError('Waitlist is only available for discounted food listings.', 400);
  }
  if (listing.status === 'expired' || listing.status === 'removed' || listing.pickupDeadline <= new Date()) {
    throw new AppError('Cannot join waitlist for an expired or removed listing.', 400);
  }
  if (listing.quantityAvailable >= qty) {
    throw new AppError('Listing still has sufficient quantity available; place a regular order directly.', 400);
  }

  const existing = await FoodWaitlist.findOne({
    foodListingId,
    customerId: req.user._id,
    status: { $in: ['waiting', 'offered'] },
  });
  if (existing) {
    return sendSuccess(res, 200, 'Already on waitlist for this listing', { waitlistEntry: existing });
  }

  const entry = await FoodWaitlist.create({
    foodListingId,
    customerId: req.user._id,
    requestedQuantity: qty,
    status: 'waiting',
  });

  return sendSuccess(res, 201, 'Joined waitlist successfully', { waitlistEntry: entry });
});

export const getMyWaitlist = asyncHandler(async (req, res) => {
  const entries = await FoodWaitlist.find({ customerId: req.user._id })
    .populate('foodListingId', 'foodName discountedPrice quantityAvailable quantityUnit pickupDeadline status')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Waitlist entries retrieved', { entries });
});

export const claimWaitlistOffer = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const entry = await FoodWaitlist.findById(req.params.id);
  if (!entry) throw new AppError('Waitlist entry not found.', 404);
  if (!entry.customerId.equals(req.user._id)) {
    throw new AppError('Not authorized to claim this waitlist offer.', 403);
  }

  if (entry.status === 'offered' && entry.offerExpiresAt && entry.offerExpiresAt <= new Date()) {
    entry.status = 'expired';
    await entry.save();
    await offerWaitlistOnRelease(entry.foodListingId);
    throw new AppError('Waitlist offer expired and was offered to the next customer.', 400);
  }

  if (!['offered', 'waiting'].includes(entry.status)) {
    throw new AppError(`Cannot claim waitlist entry with status '${entry.status}'.`, 400);
  }

  let createdOrder;

  await runInTransaction(async (session) => {
    let reservedListingId = null;
    try {
      const listing = await FoodListing.findOneAndUpdate(
        {
          _id: entry.foodListingId,
          listingType: 'discounted',
          status: { $in: ['available', 'partially_reserved'] },
          pickupDeadline: { $gt: new Date() },
          quantityAvailable: { $gte: entry.requestedQuantity },
        },
        {
          $inc: {
            quantityAvailable: -entry.requestedQuantity,
            quantityReserved: entry.requestedQuantity,
          },
        },
        { new: true, session }
      );

      if (!listing) {
        throw new AppError('Requested quantity is no longer available.', 400);
      }
      reservedListingId = listing._id;

      listing.syncStatus();
      await listing.save({ session });

      const unitPrice = Number(listing.discountedPrice);
      const totalAmount = Number((unitPrice * entry.requestedQuantity).toFixed(2));

      const [order] = await Order.create(
        [
          {
            orderId: generateBusinessId('ORD'),
            customerId: req.user._id,
            restaurantId: listing.restaurantId,
            items: [
              {
                foodListingId: listing._id,
                foodNameSnapshot: listing.foodName,
                quantity: entry.requestedQuantity,
                unitPrice,
                originalUnitPrice: listing.originalPrice,
                subtotal: totalAmount,
              },
            ],
            totalAmount,
            pickupCode: generatePickupCode(),
            paymentStatus: 'pending',
            orderStatus: 'pending',
          },
        ],
        { session }
      );

      entry.status = 'claimed';
      await entry.save({ session });
      createdOrder = order;
    } catch (err) {
      if (!session && reservedListingId) {
        const restored = await FoodListing.findOneAndUpdate(
          { _id: reservedListingId, quantityReserved: { $gte: entry.requestedQuantity } },
          {
            $inc: {
              quantityAvailable: entry.requestedQuantity,
              quantityReserved: -entry.requestedQuantity,
            },
          },
          { new: true }
        );
        if (restored) {
          restored.syncStatus();
          await restored.save();
        }
      }
      throw err;
    }
  });

  return sendSuccess(res, 201, 'Waitlist offer claimed and order created', {
    order: createdOrder,
    waitlistEntry: entry,
  });
});

export const leaveWaitlist = asyncHandler(async (req, res) => {
  const entry = await FoodWaitlist.findById(req.params.id);
  if (!entry) throw new AppError('Waitlist entry not found.', 404);
  if (!entry.customerId.equals(req.user._id)) {
    throw new AppError('Not authorized to cancel this waitlist entry.', 403);
  }

  const wasOffered = entry.status === 'offered';
  entry.status = 'cancelled';
  await entry.save();

  if (wasOffered) {
    await offerWaitlistOnRelease(entry.foodListingId);
  }

  return sendSuccess(res, 200, 'Removed from waitlist', { waitlistEntry: entry });
});
