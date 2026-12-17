import express from 'express';
import {
  documentUploadMiddleware,
  uploadKnowledgeDocument,
  getKnowledgeDocuments,
  deleteKnowledgeDocument,
  seedDefaultKnowledgeBase,
  evaluateRagSystem,
  getLatestRagEvaluation,
} from '../controllers/knowledgeBaseController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/', getKnowledgeDocuments);
router.post('/upload', documentUploadMiddleware, uploadKnowledgeDocument);
router.post('/seed-defaults', seedDefaultKnowledgeBase);
router.post('/evaluate', evaluateRagSystem);
router.get('/evaluations/latest', getLatestRagEvaluation);
router.delete('/:id', deleteKnowledgeDocument);

export default router;
