import DonationRequest from '../models/DonationRequest.js';
import FoodListing from '../models/FoodListing.js';
import Restaurant from '../models/Restaurant.js';
import PickupSlot from '../models/PickupSlot.js';
import { runInTransaction } from '../config/db.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';
import { createNotification, processListingExpirations } from '../utils/notificationHelper.js';
import {
  createPickupCredentialRecord,
  signShortLivedPickupToken,
  verifyAndBurnPickupCredential,
} from '../services/pickupCredentialService.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { isRestaurantAllowedInActiveMode } from '../utils/demoMode.js';
import { recordActivity } from '../services/activityService.js';

const getDonationWithOwnership = async (donationIdParam, user) => {
  const donation = await DonationRequest.findById(donationIdParam)
    .populate('foodListingId', 'foodName quantityUnit pickupDeadline status quantityAvailable quantityReserved')
    .populate('restaurantId', 'userId restaurantName address phone location')
    .populate('ngoId', 'name email phone ngoDetails');

  if (!donation) {
    throw new AppError('Donation request not found', 404);
  }

  const isNgo = donation.ngoId?._id?.equals(user._id);
  const isRestaurantOwner = donation.restaurantId?.userId?.equals(user._id);
  const isAdmin = user.role === 'admin';

  if (!isNgo && !isRestaurantOwner && !isAdmin) {
    throw new AppError('You are not authorized to access this donation request.', 403);
  }

  return donation;
};

const releaseDonationQuantity = async (donation, session) => {
  const listing = await FoodListing.findOneAndUpdate(
    { _id: donation.foodListingId._id || donation.foodListingId, quantityReserved: { $gte: donation.requestedQuantity } },
    {
      $inc: {
        quantityAvailable: donation.requestedQuantity,
        quantityReserved: -donation.requestedQuantity,
      },
    },
    { new: true, session }
  );
  if (listing) {
    listing.syncStatus();
    await listing.save({ session });
  }
};

export const createDonationRequest = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const {
    foodListingId,
    requestedQuantity,
    numberOfBeneficiaries,
    pickupPreference,
    requestedPickupTime,
    pickupSlotId,
    contactPerson,
    contactPhone,
    specialInstructions,
    idempotencyKey,
  } = req.body;

  if (idempotencyKey) {
    const existing = await DonationRequest.findOne({ ngoId: req.user._id, idempotencyKey });
    if (existing) {
      return sendSuccess(res, 200, 'Donation request already processed (idempotent request)', {
        donationRequest: existing,
      });
    }
  }

  // Prevent duplicate active requests from the same NGO for the same listing
  const duplicateActive = await DonationRequest.findOne({
    ngoId: req.user._id,
    foodListingId,
    status: { $in: ['pending', 'accepted', 'ready_for_pickup'] },
  });
  if (duplicateActive) {
    throw new AppError(
      'You already have an active donation request for this food listing.',
      409
    );
  }

  const qty = Number(requestedQuantity);
  let createdDonation;
  let targetRestaurant;

  await runInTransaction(async (session) => {
    let reservedListingId = null;
    let bookedSlotIdForRollback = null;

    try {
      const now = new Date();
      const listing = await FoodListing.findOneAndUpdate(
        {
          _id: foodListingId,
          listingType: 'donation',
          status: { $in: ['available', 'partially_reserved'] },
          pickupDeadline: { $gt: now },
          quantityAvailable: { $gte: qty },
        },
        {
          $inc: {
            quantityAvailable: -qty,
            quantityReserved: qty,
          },
        },
        { new: true, session }
      );

      if (!listing) {
        const existingListing = await FoodListing.findById(foodListingId).session(session);
        if (!existingListing) {
          throw new AppError('Donation food listing not found.', 404);
        }
        if (existingListing.listingType !== 'donation') {
          throw new AppError('Only donation listings can be requested through donation APIs.', 400);
        }
        if (
          existingListing.status === 'expired' ||
          existingListing.status === 'removed' ||
          existingListing.pickupDeadline <= now
        ) {
          throw new AppError('This donation listing has expired or been removed.', 400);
        }
        throw new AppError(
          `Requested quantity exceeds available quantity (${existingListing.quantityAvailable}).`,
          400
        );
      }

      reservedListingId = listing._id;

      targetRestaurant = await Restaurant.findById(listing.restaurantId).session(session);
      if (!targetRestaurant || !isRestaurantAllowedInActiveMode(targetRestaurant.verificationStatus)) {
        throw new AppError('Donations can only be requested from verified or demo-enabled restaurants.', 403);
      }

      listing.syncStatus();
      await listing.save({ session });

      if (pickupSlotId) {
        const bookedSlot = await PickupSlot.findOneAndUpdate(
          {
            _id: pickupSlotId,
            restaurantId: listing.restaurantId,
            isActive: true,
            endTime: { $gt: new Date() },
            $expr: { $lt: ['$bookedCount', '$maxCapacity'] },
          },
          { $inc: { bookedCount: 1 } },
          { new: true, session }
        );
        if (!bookedSlot) {
          throw new AppError('Selected pickup slot is full or unavailable.', 400);
        }
        bookedSlotIdForRollback = bookedSlot._id;
      }

      const rawOtp = generatePickupCode();
      const [donation] = await DonationRequest.create(
        [
          {
            donationId: generateBusinessId('DON'),
            foodListingId: listing._id,
            restaurantId: listing.restaurantId,
            ngoId: req.user._id,
            requestedQuantity: qty,
            numberOfBeneficiaries: Number(numberOfBeneficiaries),
            pickupPreference: pickupPreference || 'ngo_pickup',
            requestedPickupTime: requestedPickupTime ? new Date(requestedPickupTime) : undefined,
            ...(pickupSlotId ? { pickupSlotId } : {}),
            contactPerson,
            contactPhone,
            specialInstructions: specialInstructions || '',
            pickupCode: rawOtp,
            status: 'pending',
            orderedAt: new Date(),
            requestedAt: new Date(),
            scheduledAt: requestedPickupTime ? new Date(requestedPickupTime) : new Date(),
            trackingStatus: 'awaiting_ready',
            trackingEvents: [{ status: 'awaiting_ready', note: 'Donation request submitted' }],
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        { session }
      );

      await createPickupCredentialRecord(
        {
          credentialType: 'donation',
          donationRequestId: donation._id,
          ownerUserId: req.user._id,
          restaurantId: listing.restaurantId,
          rawOtp,
          expiresAt: listing.pickupDeadline || new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
        session
      );

      createdDonation = donation;
    } catch (err) {
      if (!session) {
        if (bookedSlotIdForRollback) {
          await PickupSlot.findOneAndUpdate(
            { _id: bookedSlotIdForRollback, bookedCount: { $gte: 1 } },
            { $inc: { bookedCount: -1 } }
          );
        }
        if (reservedListingId) {
          const restored = await FoodListing.findOneAndUpdate(
            { _id: reservedListingId, quantityReserved: { $gte: qty } },
            { $inc: { quantityAvailable: qty, quantityReserved: -qty } },
            { new: true }
          );
          if (restored) {
            restored.syncStatus();
            await restored.save();
          }
        }
      }
      throw err;
    }
  });

  if (targetRestaurant?.userId) {
    const ngoName = req.user.ngoDetails?.organizationName || req.user.name;
    await createNotification({
      userId: targetRestaurant.userId,
      title: 'New Donation Request Received',
      message: `${ngoName} requested ${qty} units for ${numberOfBeneficiaries} beneficiaries (${createdDonation.donationId}).`,
      type: 'donation_new',
      relatedId: createdDonation._id,
      relatedModel: 'DonationRequest',
    });
  }

  await recordActivity({
    entityType: 'donation',
    entityId: createdDonation._id,
    actorId: req.user._id,
    actorRole: 'ngo',
    action: 'donation.requested',
    description: `NGO requested ${qty} units (${createdDonation.donationId})`,
    newStatus: 'pending',
  });

  return sendSuccess(res, 201, 'Donation request submitted successfully', {
    donationRequest: createdDonation,
  });
});

export const getMyDonationRequests = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const query = { ngoId: req.user._id };
  if (status) query.status = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [requests, total] = await Promise.all([
    DonationRequest.find(query)
      .populate(
        'foodListingId',
        'foodName description foodImage category quantityUnit preparationDateTime pickupDeadline storageInstructions allergens status'
      )
      .populate('restaurantId', 'restaurantName address phone location profileImage')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    DonationRequest.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'NGO donation requests retrieved successfully', {
    requests,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const getRestaurantDonationRequests = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) {
    throw new AppError('Restaurant profile not found.', 404);
  }

  const { status, page = 1, limit = 20 } = req.query;
  const query = { restaurantId: restaurant._id };
  if (status) query.status = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [requests, total] = await Promise.all([
    DonationRequest.find(query)
      .populate(
        'foodListingId',
        'foodName foodImage category quantityUnit preparationDateTime pickupDeadline status'
      )
      .populate('ngoId', 'name email phone address ngoDetails verificationStatus isDemo')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    DonationRequest.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Restaurant donation requests retrieved successfully', {
    requests,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

export const getDonationById = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  return sendSuccess(res, 200, 'Donation request retrieved successfully', {
    donationRequest: donation,
  });
});

export const acceptDonation = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  if (!donation.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can accept this donation request.', 403);
  }
  if (donation.status !== 'pending') {
    throw new AppError(`Cannot accept donation request with status '${donation.status}'.`, 400);
  }

  donation.status = 'accepted';
  donation.approvedAt = new Date();
  await donation.save();

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.approved',
    description: `Restaurant accepted donation request ${donation.donationId}`,
    previousStatus: 'pending',
    newStatus: 'accepted',
  });

  await createNotification({
    userId: donation.ngoId._id,
    title: 'Donation Request Accepted',
    message: `Your donation request ${donation.donationId} was accepted by ${donation.restaurantId.restaurantName}.`,
    type: 'donation_accepted',
    relatedId: donation._id,
    relatedModel: 'DonationRequest',
  });

  return sendSuccess(res, 200, 'Donation request accepted', { donationRequest: donation });
});

export const rejectDonation = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  if (!donation.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can reject this donation request.', 403);
  }
  if (!['pending', 'accepted'].includes(donation.status)) {
    throw new AppError(`Cannot reject donation request with status '${donation.status}'.`, 400);
  }

  await runInTransaction(async (session) => {
    await releaseDonationQuantity(donation, session);
    if (donation.pickupSlotId) {
      await PickupSlot.findOneAndUpdate(
        { _id: donation.pickupSlotId, bookedCount: { $gte: 1 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }
    const prevDonStatus = donation.status;
    donation.status = 'rejected';
    donation.rejectedAt = new Date();
    donation.rejectionReason = req.body?.reason || 'Rejected by restaurant';
    await donation.save({ session });
  });

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.rejected',
    description: `Rejected donation request ${donation.donationId}: ${donation.rejectionReason}`,
    newStatus: 'rejected',
  });

  await createNotification({
    userId: donation.ngoId._id,
    title: 'Donation Request Rejected',
    message: `Your donation request ${donation.donationId} was rejected. Reason: ${donation.rejectionReason}`,
    type: 'donation_rejected',
    relatedId: donation._id,
    relatedModel: 'DonationRequest',
  });

  return sendSuccess(res, 200, 'Donation request rejected and quantity released', {
    donationRequest: donation,
  });
});

export const markDonationReady = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  if (!donation.restaurantId.userId.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can mark this donation ready.', 403);
  }
  if (donation.status !== 'accepted') {
    throw new AppError(
      `Donation request must be accepted before marking ready (current: ${donation.status}).`,
      400
    );
  }

  donation.status = 'ready_for_pickup';
  donation.trackingStatus = 'ready';
  donation.trackingEvents.push({
    status: 'ready',
    note: 'Marked ready for collection by restaurant',
  });
  await donation.save();

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.ready_for_pickup',
    description: `Marked donation ${donation.donationId} ready for collection`,
    previousStatus: 'accepted',
    newStatus: 'ready_for_pickup',
  });

  await createNotification({
    userId: donation.ngoId._id,
    title: 'Donation Ready for Collection',
    message: `Donation ${donation.donationId} is ready for collection! Open your Pickup Pass to view your QR and verification code.`,
    type: 'donation_ready',
    relatedId: donation._id,
    relatedModel: 'DonationRequest',
  });

  return sendSuccess(res, 200, 'Donation marked ready for collection', {
    donationRequest: donation,
  });
});

export const getDonationPickupPass = asyncHandler(async (req, res) => {
  const donation = await DonationRequest.findById(req.params.id)
    .select('+pickupCode')
    .populate('restaurantId', 'restaurantName address phone');

  if (!donation) {
    throw new AppError('Donation request not found', 404);
  }

  if (!donation.ngoId.equals(req.user._id)) {
    throw new AppError('Only the owning NGO can view this donation pickup pass.', 403);
  }

  if (['cancelled', 'rejected', 'expired'].includes(donation.status)) {
    throw new AppError(`Pickup pass is unavailable for ${donation.status} donations.`, 400);
  }

  const verificationToken = signShortLivedPickupToken({
    credentialType: 'donation',
    entityId: donation._id,
    ownerUserId: req.user._id,
  });

  return sendSuccess(res, 200, 'Protected donation credential retrieved', {
    pickupPass: {
      donationId: donation.donationId,
      status: donation.status,
      pickupCode: donation.pickupCode,
      verificationToken,
      qrPayload: JSON.stringify({
        type: 'donation',
        donationId: donation.donationId,
        pickupCode: donation.pickupCode,
        token: verificationToken,
      }),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    },
  });
});

export const verifyDonationPickup = asyncHandler(async (req, res) => {
  await processListingExpirations();

  const donation = await DonationRequest.findById(req.params.id)
    .select('+pickupCode')
    .populate('foodListingId', 'foodName quantityUnit pickupDeadline status quantityAvailable quantityReserved')
    .populate('restaurantId', 'userId restaurantName address phone location')
    .populate('ngoId', 'name email phone ngoDetails');

  if (!donation) {
    throw new AppError('Donation request not found', 404);
  }
  if (!donation.restaurantId?.userId?.equals(req.user._id)) {
    throw new AppError(
      'Unauthorized: only the owning restaurant can confirm donation collection.',
      403
    );
  }

  if (!['accepted', 'ready_for_pickup', 'handed_over'].includes(donation.status)) {
    throw new AppError(
      `Cannot verify collection for donation with status '${donation.status}'.`,
      400
    );
  }

  await verifyAndBurnPickupCredential({
    credentialType: 'donation',
    entityId: donation._id,
    providedOtp: req.body.pickupCode,
    legacyPlainOtp: donation.pickupCode,
  });

  let verifiedDonation;
  await runInTransaction(async (session) => {
    const lockedDonation = await DonationRequest.findOneAndUpdate(
      {
        _id: donation._id,
        status: { $in: ['accepted', 'ready_for_pickup', 'handed_over'] },
      },
      {
        $set: {
          status: 'completed',
          pickedUpAt: new Date(),
          completedAt: new Date(),
          trackingStatus: 'collected',
        },
        $push: {
          trackingEvents: {
            status: 'collected',
            note: 'Collection verified by restaurant OTP',
            timestamp: new Date(),
          },
        },
      },
      { new: true, session }
    );

    if (!lockedDonation) {
      throw new AppError('Donation collection has already been verified or is not ready.', 409);
    }

    const listingId = donation.foodListingId._id || donation.foodListingId;
    const listing = await FoodListing.findOneAndUpdate(
      { _id: listingId, quantityReserved: { $gte: donation.requestedQuantity } },
      {
        $inc: {
          quantityReserved: -donation.requestedQuantity,
          quantityCompleted: donation.requestedQuantity,
        },
      },
      { new: true, session }
    );
    if (listing) {
      listing.syncStatus();
      await listing.save({ session });
    }

    verifiedDonation = lockedDonation;
  });

  await createNotification({
    userId: donation.ngoId._id,
    title: 'Donation Collection Completed',
    message: `Collection for donation ${donation.donationId} has been verified and recorded.`,
    type: 'donation_completed',
    relatedId: donation._id,
    relatedModel: 'DonationRequest',
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.pickup_verified',
    entityType: 'DonationRequest',
    entityId: donation._id,
    summary: `Verified NGO collection handover for donation ${donation.donationId}`,
    ipAddress: req.ip,
  });

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.completed',
    description: `Verified OTP & completed donation ${donation.donationId}`,
    previousStatus: donation.status,
    newStatus: 'completed',
  });

  return sendSuccess(res, 200, 'Donation collection verified and completed', {
    donationRequest: verifiedDonation,
  });
});

export const markDonationHandedOver = asyncHandler(async (req, res) => {
  await processListingExpirations();
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  if (!donation.restaurantId?.userId?.equals(req.user._id)) {
    throw new AppError('Only the owning restaurant can confirm food handover.', 403);
  }
  if (!['accepted', 'ready_for_pickup'].includes(donation.status)) {
    throw new AppError(
      `Cannot confirm handover for donation with status '${donation.status}'.`,
      400
    );
  }
  if (
    donation.foodListingId?.pickupDeadline &&
    new Date(donation.foodListingId.pickupDeadline) <= new Date()
  ) {
    throw new AppError('Cannot hand over expired food listings.', 400);
  }

  donation.status = 'handed_over';
  donation.handedOverAt = new Date();
  donation.trackingStatus = 'arrived';
  donation.trackingEvents.push({
    status: 'handed_over',
    note: 'Restaurant confirmed food handover; awaiting NGO collection confirmation',
    timestamp: new Date(),
  });
  await donation.save();

  await createNotification({
    userId: donation.ngoId._id,
    title: 'Donation Handed Over',
    message: `${donation.restaurantId.restaurantName} confirmed handover for ${donation.donationId}. Please confirm collection upon arrival.`,
    type: 'donation_ready',
    relatedId: donation._id,
    relatedModel: 'DonationRequest',
  });

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'restaurant',
    action: 'donation.handed_over',
    entityType: 'DonationRequest',
    entityId: donation._id,
    summary: `Restaurant marked donation ${donation.donationId} as handed_over`,
    ipAddress: req.ip,
  });

  return sendSuccess(res, 200, 'Donation marked as handed over', {
    donationRequest: donation,
  });
});

export const confirmDonationCollection = asyncHandler(async (req, res) => {
  await processListingExpirations();
  const donation = await DonationRequest.findById(req.params.id)
    .select('+pickupCode')
    .populate('foodListingId', 'foodName quantityUnit pickupDeadline status quantityAvailable quantityReserved')
    .populate('restaurantId', 'userId restaurantName address phone location')
    .populate('ngoId', 'name email phone ngoDetails');

  if (!donation) {
    throw new AppError('Donation request not found', 404);
  }
  if (!donation.ngoId?._id?.equals(req.user._id)) {
    throw new AppError('Only the requesting NGO can confirm collection.', 403);
  }
  if (donation.status !== 'handed_over') {
    throw new AppError(
      'Restaurant must confirm food handover before the NGO can finalize collection.',
      400
    );
  }

  let completedDonation;
  await runInTransaction(async (session) => {
    const locked = await DonationRequest.findOneAndUpdate(
      { _id: donation._id, status: 'handed_over' },
      {
        $set: {
          status: 'completed',
          pickedUpAt: new Date(),
          completedAt: new Date(),
          trackingStatus: 'collected',
        },
        $push: {
          trackingEvents: {
            status: 'collected',
            note: 'NGO confirmed receipt and collection of handed-over donation',
            timestamp: new Date(),
          },
        },
      },
      { new: true, session }
    );

    if (!locked) {
      throw new AppError('Donation collection was already confirmed or is no longer handed over.', 409);
    }

    const listingId = donation.foodListingId?._id || donation.foodListingId;
    const listing = await FoodListing.findOneAndUpdate(
      { _id: listingId, quantityReserved: { $gte: donation.requestedQuantity } },
      {
        $inc: {
          quantityReserved: -donation.requestedQuantity,
          quantityCompleted: donation.requestedQuantity,
        },
      },
      { new: true, session }
    );
    if (listing) {
      listing.syncStatus();
      await listing.save({ session });
    }

    completedDonation = locked;
  });

  if (donation.restaurantId?.userId) {
    await createNotification({
      userId: donation.restaurantId.userId,
      title: 'Donation Collection Confirmed by NGO',
      message: `${donation.ngoId.ngoDetails?.organizationName || donation.ngoId.name} confirmed collection for ${donation.donationId}.`,
      type: 'donation_completed',
      relatedId: donation._id,
      relatedModel: 'DonationRequest',
    });
  }

  await recordAuditLog({
    actorId: req.user._id,
    actorRole: 'ngo',
    action: 'donation.ngo_confirmed_collection',
    entityType: 'DonationRequest',
    entityId: donation._id,
    summary: `NGO confirmed collection for handed-over donation ${donation.donationId}`,
    ipAddress: req.ip,
  });

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'ngo',
    action: 'donation.completed',
    description: `NGO confirmed receipt & completed donation ${donation.donationId}`,
    previousStatus: 'handed_over',
    newStatus: 'completed',
  });

  return sendSuccess(res, 200, 'Donation collection confirmed and completed', {
    donationRequest: completedDonation,
  });
});

export const cancelDonation = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  if (!donation.ngoId._id.equals(req.user._id)) {
    throw new AppError('Only the requesting NGO can cancel this donation request.', 403);
  }
  if (!['pending', 'accepted'].includes(donation.status)) {
    throw new AppError(`Cannot cancel donation request with status '${donation.status}'.`, 400);
  }

  await runInTransaction(async (session) => {
    await releaseDonationQuantity(donation, session);
    if (donation.pickupSlotId) {
      await PickupSlot.findOneAndUpdate(
        { _id: donation.pickupSlotId, bookedCount: { $gte: 1 } },
        { $inc: { bookedCount: -1 } },
        { session }
      );
    }
    donation.status = 'cancelled';
    donation.cancelledAt = new Date();
    donation.cancellationReason = req.body?.reason || 'Cancelled by NGO';
    await donation.save({ session });
  });

  await recordActivity({
    entityType: 'donation',
    entityId: donation._id,
    actorId: req.user._id,
    actorRole: 'ngo',
    action: 'donation.cancelled',
    description: `NGO cancelled donation request ${donation.donationId}`,
    newStatus: 'cancelled',
  });

  if (donation.restaurantId?.userId) {
    await createNotification({
      userId: donation.restaurantId.userId,
      title: 'Donation Request Cancelled',
      message: `NGO cancelled donation request ${donation.donationId}. Quantity has been restored.`,
      type: 'donation_cancelled',
      relatedId: donation._id,
      relatedModel: 'DonationRequest',
    });
  }

  return sendSuccess(res, 200, 'Donation request cancelled', { donationRequest: donation });
});

export const updateDonationTracking = asyncHandler(async (req, res) => {
  const donation = await getDonationWithOwnership(req.params.id, req.user);
  const { trackingStatus, note = '', coordinates, sharingConsent = false } = req.body;

  if (!['en_route', 'arrived'].includes(trackingStatus)) {
    throw new AppError('NGOs can update live tracking status to en_route or arrived.', 400);
  }

  if (!donation.ngoId._id.equals(req.user._id)) {
    throw new AppError('Only the requesting NGO can share collection arrival status.', 403);
  }

  if (!['accepted', 'ready_for_pickup'].includes(donation.status)) {
    throw new AppError('Live tracking is only active for accepted or ready donations.', 400);
  }

  donation.trackingStatus = trackingStatus;
  donation.trackingEvents.push({
    status: trackingStatus,
    note: note || `NGO marked status as ${trackingStatus}`,
  });

  if (sharingConsent && Array.isArray(coordinates) && coordinates.length === 2) {
    donation.ngoLocation = {
      coordinates: [Number(coordinates[0]), Number(coordinates[1])],
      updatedAt: new Date(),
      sharingConsent: true,
    };
  }

  await donation.save();

  let travelEstimate = null;
  const destCoords = donation.restaurantId?.location?.coordinates;
  const srcCoords = donation.ngoLocation?.coordinates;
  if (Array.isArray(destCoords) && Array.isArray(srcCoords)) {
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(destCoords[1] - srcCoords[1]);
    const dLng = toRad(destCoords[0] - srcCoords[0]);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(srcCoords[1])) * Math.cos(toRad(destCoords[1])) * Math.sin(dLng / 2) ** 2;
    const distanceKm = Number((6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
    travelEstimate = {
      distanceKm,
      estimatedMinutes: Math.max(3, Math.round((distanceKm / 25) * 60)),
      source: 'haversine_estimate',
    };
  }

  if (donation.restaurantId?.userId) {
    await createNotification({
      userId: donation.restaurantId.userId,
      title: `NGO Collection Update (${donation.donationId})`,
      message: `${donation.ngoId?.ngoDetails?.organizationName || donation.ngoId?.name} is ${trackingStatus.replace('_', ' ')}.`,
      type: 'system',
      relatedId: donation._id,
      relatedModel: 'DonationRequest',
    });
  }

  return sendSuccess(res, 200, 'Donation collection tracking updated', {
    donationRequest: donation,
    travelEstimate,
  });
});
