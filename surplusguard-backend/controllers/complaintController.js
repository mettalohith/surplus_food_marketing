import Complaint from '../models/Complaint.js';
import Order from '../models/Order.js';
import FoodListing from '../models/FoodListing.js';
import { uploadImage } from '../config/cloudinary.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

export const createComplaint = asyncHandler(async (req, res) => {
  const { relatedOrderId, relatedListingId, category, description } = req.body;

  if (!category || !description) {
    throw new AppError('category and description are required.', 400);
  }

  if (relatedOrderId) {
    const order = await Order.findById(relatedOrderId);
    if (!order) {
      throw new AppError('Related order not found.', 404);
    }
  }

  if (relatedListingId) {
    const listing = await FoodListing.findById(relatedListingId);
    if (!listing) {
      throw new AppError('Related food listing not found.', 404);
    }
  }

  const evidenceImages = [];
  if (Array.isArray(req.files) && req.files.length > 0) {
    for (const file of req.files) {
      const uploaded = await uploadImage(file, 'complaints');
      if (uploaded) {
        evidenceImages.push(uploaded.url);
      }
    }
  }

  const complaint = await Complaint.create({
    reportedBy: req.user._id,
    relatedOrderId: relatedOrderId || undefined,
    relatedListingId: relatedListingId || undefined,
    category,
    description,
    evidenceImages,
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
