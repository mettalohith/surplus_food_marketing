import express from 'express';
import {
  getProfile,
  updateProfile,
  changePassword,
  getUserDashboard,
} from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { updateProfileValidator, changePasswordValidator } from '../validators/authValidator.js';

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put(
  '/profile',
  uploadSingleImage('profileImage'),
  updateProfileValidator,
  validateRequest,
  updateProfile
);
router.put('/change-password', changePasswordValidator, validateRequest, changePassword);
router.get('/dashboard', getUserDashboard);

export default router;
