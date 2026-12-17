import express from 'express';
import {
  createSignedUploadPayload,
  DEFAULT_CLOUDINARY_FOLDER,
  verifyCloudinaryHealth,
} from '../config/cloudinary.js';
import { asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

/**
 * Generate a signed Cloudinary upload payload exclusively on the backend.
 * POST /api/uploads/signature
 */
router.post(
  '/signature',
  protect,
  asyncHandler(async (req, res) => {
    const folder = req.body?.folder || req.query?.folder || DEFAULT_CLOUDINARY_FOLDER;
    const payload = createSignedUploadPayload({ folder });
    return sendSuccess(res, 200, 'Upload signature generated', payload);
  })
);

/**
 * Admin diagnostic check for Cloudinary configuration.
 * GET /api/uploads/health
 */
router.get(
  '/health',
  protect,
  authorize('admin'),
  asyncHandler(async (_req, res) => {
    const status = await verifyCloudinaryHealth();
    return sendSuccess(res, 200, 'Cloudinary health checked', status);
  })
);

export default router;
