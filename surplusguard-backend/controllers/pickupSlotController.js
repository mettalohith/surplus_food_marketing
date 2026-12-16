import PickupSlot from '../models/PickupSlot.js';
import Restaurant from '../models/Restaurant.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

export const createPickupSlot = asyncHandler(async (req, res) => {
  const { slotLabel, startTime, endTime, maxCapacity } = req.body;
  if (!slotLabel || !startTime || !endTime || !maxCapacity) {
    throw new AppError('slotLabel, startTime, endTime, and maxCapacity are required.', 400);
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  if (end <= start) {
    throw new AppError('endTime must be after startTime.', 400);
  }

  const slot = await PickupSlot.create({
    restaurantId: req.restaurant._id,
    slotLabel,
    startTime: start,
    endTime: end,
    maxCapacity: Number(maxCapacity),
  });

  return sendSuccess(res, 201, 'Pickup slot created', { slot });
});

export const getRestaurantPickupSlots = asyncHandler(async (req, res) => {
  const slots = await PickupSlot.find({
    restaurantId: req.params.restaurantId,
    isActive: true,
    endTime: { $gt: new Date() },
  }).sort({ startTime: 1 });

  return sendSuccess(res, 200, 'Available pickup slots retrieved', { slots });
});

export const getMyPickupSlots = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  if (!restaurant) throw new AppError('Restaurant profile not found.', 404);

  const slots = await PickupSlot.find({ restaurantId: restaurant._id }).sort({ startTime: 1 });
  return sendSuccess(res, 200, 'Restaurant pickup slots retrieved', { slots });
});

export const updatePickupSlot = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  const slot = await PickupSlot.findById(req.params.id);
  if (!slot) throw new AppError('Pickup slot not found.', 404);
  if (!restaurant || !slot.restaurantId.equals(restaurant._id)) {
    throw new AppError('Not authorized to modify this pickup slot.', 403);
  }

  const { maxCapacity, isActive, slotLabel } = req.body;
  if (maxCapacity !== undefined) {
    if (Number(maxCapacity) < slot.bookedCount) {
      throw new AppError('maxCapacity cannot be less than current bookedCount.', 400);
    }
    slot.maxCapacity = Number(maxCapacity);
  }
  if (isActive !== undefined) slot.isActive = Boolean(isActive);
  if (slotLabel !== undefined) slot.slotLabel = slotLabel;
  await slot.save();

  return sendSuccess(res, 200, 'Pickup slot updated', { slot });
});

export const deletePickupSlot = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ userId: req.user._id });
  const slot = await PickupSlot.findById(req.params.id);
  if (!slot) throw new AppError('Pickup slot not found.', 404);
  if (!restaurant || !slot.restaurantId.equals(restaurant._id)) {
    throw new AppError('Not authorized to delete this pickup slot.', 403);
  }

  await slot.deleteOne();
  return sendSuccess(res, 200, 'Pickup slot removed', {});
});
