import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  getAIStatus,
  testGeminiAuthentication,
  getSafetySources,
  chatWithAssistant,
  askFoodSafetyAdvisor,
  listConversations,
  getConversation,
  analyzeFoodImage,
  processVoiceListing,
  translateContent,
  getRecommendations,
  getPreferences,
  updatePreferences,
} from '../controllers/aiController.js';
import { protect, optionalAuth } from '../middleware/authMiddleware.js';
import { authorize, requireVerifiedAccount } from '../middleware/roleMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';

const router = express.Router();

const aiLimiter =
  process.env.NODE_ENV === 'test'
    ? (_req, _res, next) => next()
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          success: false,
          message: 'Too many AI requests from this IP. Please slow down.',
          data: null,
        },
      });

router.get('/status', getAIStatus);
router.get('/test-auth', protect, authorize('admin'), testGeminiAuthentication);
router.get('/safety/sources', getSafetySources);
router.post('/chat', aiLimiter, optionalAuth, chatWithAssistant);
router.post('/food-safety-advisor', aiLimiter, optionalAuth, askFoodSafetyAdvisor);
router.post('/safety/query', aiLimiter, optionalAuth, askFoodSafetyAdvisor);
router.get('/safety/history', protect, listConversations);
router.post('/translate', aiLimiter, optionalAuth, translateContent);
router.get('/recommendations', optionalAuth, getRecommendations);

router.get('/conversations', protect, listConversations);
router.get('/conversations/:id', protect, getConversation);
router.get('/preferences', protect, getPreferences);
router.put('/preferences', protect, updatePreferences);

router.post(
  '/food-image-analysis',
  aiLimiter,
  protect,
  authorize('restaurant'),
  requireVerifiedAccount,
  uploadSingleImage('foodImage'),
  analyzeFoodImage
);

router.post(
  '/voice-listing',
  aiLimiter,
  protect,
  authorize('restaurant'),
  requireVerifiedAccount,
  processVoiceListing
);

export default router;
