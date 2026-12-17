import Complaint from '../models/Complaint.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import { parseUploadedImagePayload, uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

export const createComplaint = asyncHandler(async (req, res) => {
  const { relatedOrderId, relatedListingId, relatedDonationId, category, description } = req.body;

  if (!category || !description) {
    throw new AppError('category and description are required.', 400);
  }

  if (relatedOrderId) {
    const order = await Order.findById(relatedOrderId);
    if (!order) {
      throw new AppError('Related order not found.', 404);
    }
    const isCustomer = order.customerId.equals(req.user._id);
    const isAdmin = req.user.role === 'admin';
    let isRestaurantOwner = false;
    if (req.user.role === 'restaurant') {
      const restaurant = await Restaurant.findOne({ userId: req.user._id });
      isRestaurantOwner = Boolean(restaurant && order.restaurantId.equals(restaurant._id));
    }
    if (!isCustomer && !isRestaurantOwner && !isAdmin) {
      throw new AppError('You are not authorized to file a complaint against this order.', 403);
    }
  }

  if (relatedDonationId) {
    const donation = await DonationRequest.findById(relatedDonationId);
    if (!donation) {
      throw new AppError('Related donation request not found.', 404);
    }
    const isNgo = donation.ngoId.equals(req.user._id);
    const isAdmin = req.user.role === 'admin';
    let isRestaurantOwner = false;
    if (req.user.role === 'restaurant') {
      const restaurant = await Restaurant.findOne({ userId: req.user._id });
      isRestaurantOwner = Boolean(restaurant && donation.restaurantId.equals(restaurant._id));
    }
    if (!isNgo && !isRestaurantOwner && !isAdmin) {
      throw new AppError('You are not authorized to file a complaint against this donation.', 403);
    }
  }

  if (relatedListingId) {
    const listing = await FoodListing.findById(relatedListingId);
    if (!listing) {
      throw new AppError('Related food listing not found.', 404);
    }
  }

  const evidenceImages = [];
  const evidenceImageMetadata = [];
  if (Array.isArray(req.files) && req.files.length > 0) {
    for (const file of req.files) {
      const uploaded = await uploadImage(file, 'complaints');
      if (uploaded) {
        evidenceImages.push(uploaded.url);
        evidenceImageMetadata.push(uploaded);
      }
    }
  } else if (req.body.evidenceImages) {
    let urls = req.body.evidenceImages;
    if (typeof urls === 'string') {
      try {
        urls = JSON.parse(urls);
      } catch {
        urls = [urls];
      }
    }
    let metas = req.body.evidenceImageMetadata || [];
    if (typeof metas === 'string') {
      try {
        metas = JSON.parse(metas);
      } catch {
        metas = [];
      }
    }
    if (Array.isArray(urls)) {
      urls.slice(0, 5).forEach((u, idx) => {
        const parsed = parseUploadedImagePayload(u, Array.isArray(metas) ? metas[idx] : null);
        if (parsed) {
          evidenceImages.push(parsed.url);
          evidenceImageMetadata.push(parsed);
        }
      });
    }
  }

  const complaint = await Complaint.create({
    reportedBy: req.user._id,
    relatedOrderId: relatedOrderId || undefined,
    relatedListingId: relatedListingId || undefined,
    relatedDonationId: relatedDonationId || undefined,
    category,
    description,
    evidenceImages,
    evidenceImageMetadata,
  });

  return sendSuccess(res, 201, 'Complaint submitted successfully', { complaint });
});

export const getMyComplaints = asyncHandler(async (req, res) => {
  const complaints = await Complaint.find({ reportedBy: req.user._id })
    .populate('relatedOrderId', 'orderId orderStatus totalAmount')
    .populate('relatedListingId', 'foodName listingType')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Your complaints retrieved successfully', { complaints });
});

export const getComplaintById = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id)
    .populate('reportedBy', 'name email role')
    .populate('relatedOrderId', 'orderId orderStatus totalAmount')
    .populate('relatedListingId', 'foodName listingType');

  if (!complaint) {
    throw new AppError('Complaint not found.', 404);
  }

  const isReporter = complaint.reportedBy?._id?.equals(req.user._id);
  const isAdmin = req.user.role === 'admin';
  if (!isReporter && !isAdmin) {
    throw new AppError('You are not authorized to view this complaint.', 403);
  }

  return sendSuccess(res, 200, 'Complaint retrieved successfully', { complaint });
});
