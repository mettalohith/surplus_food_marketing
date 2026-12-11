import express from 'express';
import {
  createComplaint,
  getMyComplaints,
  getComplaintById,
} from '../controllers/complaintController.js';
import { protect } from '../middleware/authMiddleware.js';
import { uploadMultipleImages } from '../middleware/uploadMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/', uploadMultipleImages('evidenceImages', 5), createComplaint);
router.get('/my-complaints', getMyComplaints);
router.get('/:id', getComplaintById);

export default router;
