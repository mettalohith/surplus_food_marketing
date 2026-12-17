import fs from 'fs';
import multer from 'multer';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import RagEvaluationRun from '../models/RagEvaluationRun.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { ingestKnowledgeDocument } from '../services/documentIngestionService.js';
import { getVectorBackendType } from '../services/vectorSearchService.js';
import { getConfiguredProvider, isLLMConfigured } from '../services/aiProviderService.js';
import { seedMissingKnowledgeDocs } from '../scripts/seedKnowledgeBase.js';
import { runRagEvaluation } from '../services/ragEvaluationService.js';

export const documentUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB PDF/text limit
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'text/plain', 'text/markdown'];
    const extOk = /\.(pdf|txt|md)$/i.test(file.originalname || '');
    if (allowed.includes(file.mimetype) || extOk) {
      cb(null, true);
    } else {
      cb(new AppError('Only PDF, TXT, or MD documents are allowed.', 400));
    }
  },
}).single('document');

export const uploadKnowledgeDocument = asyncHandler(async (req, res) => {
  const {
    title,
    sourceUrl = '',
    category = 'platform_guide',
    isOfficialGuidance = false,
    rawText,
  } = req.body;

  if (!title || !String(title).trim()) {
    throw new AppError('Document title is required.', 400);
  }

  if (!req.file && (!rawText || !String(rawText).trim())) {
    throw new AppError('Upload a PDF/TXT/MD file or provide document text.', 400);
  }

  const safeOfficialFlag =
    category === 'demo_test'
      ? false
      : isOfficialGuidance === true || isOfficialGuidance === 'true';

  try {
    const result = await ingestKnowledgeDocument({
      title: String(title).trim(),
      fileName: req.file?.originalname || `${title.toLowerCase().replace(/\s+/g, '-')}.txt`,
      sourceUrl,
      category,
      isOfficialGuidance: safeOfficialFlag,
      uploadedBy: req.user._id,
      rawText,
      fileBuffer: req.file?.buffer,
      mimeType: req.file?.mimetype,
    });

    return sendSuccess(res, 201, 'Knowledge base document ingested and indexed', result);
  } finally {
    if (req.file?.path) {
      fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
});

export const getKnowledgeDocuments = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const query = category ? { category } : {};
  const [documents, totalChunks, totalIndexedDocuments] = await Promise.all([
    KnowledgeDocument.find(query).populate('uploadedBy', 'name email').sort({ createdAt: -1 }),
    DocumentChunk.countDocuments({}),
    KnowledgeDocument.countDocuments({ status: 'indexed' }),
  ]);

  const provider = getConfiguredProvider();
  const embeddingModel = process.env.EMBEDDING_MODEL || 'gemini-embedding-001';
  const llmModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

  return sendSuccess(res, 200, 'Knowledge base documents retrieved', {
    documents,
    summary: {
      totalDocuments: totalIndexedDocuments,
      totalChunks,
      embeddingModel,
      llmProvider: provider || 'unconfigured',
      llmModel: provider ? llmModel : 'unconfigured',
      vectorBackend: getVectorBackendType(),
      configured: isLLMConfigured(),
    },
  });
});

export const deleteKnowledgeDocument = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) {
    throw new AppError('Knowledge document not found.', 404);
  }

  await DocumentChunk.deleteMany({ documentId: doc._id });
  await doc.deleteOne();

  return sendSuccess(res, 200, 'Knowledge base document and vectors removed', {});
});

export const seedDefaultKnowledgeBase = asyncHandler(async (req, res) => {
  const results = await seedMissingKnowledgeDocs(req.user._id);
  return sendSuccess(res, 200, 'Reference knowledge base sync completed', { results });
});

export const evaluateRagSystem = asyncHandler(async (req, res) => {
  const { topK = 5, evaluateLLM = true, maxLlmSamples = 10 } = req.body || {};
  const evaluationRun = await runRagEvaluation({
    triggeredBy: req.user._id,
    topK,
    evaluateLLM: Boolean(evaluateLLM),
    maxLlmSamples: Math.min(32, Math.max(1, Number(maxLlmSamples) || 10)),
  });

  return sendSuccess(res, 200, 'RAG evaluation run completed', { evaluationRun });
});

export const getLatestRagEvaluation = asyncHandler(async (_req, res) => {
  const [latestRun, recentRuns] = await Promise.all([
    RagEvaluationRun.findOne({}).sort({ createdAt: -1 }).lean(),
    RagEvaluationRun.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .select('createdAt topK evaluateLLM metrics vectorBackend llmModel embeddingModel')
      .lean(),
  ]);

  return sendSuccess(res, 200, 'RAG evaluation summary retrieved', {
    latestRun: latestRun || null,
    recentRuns,
  });
});
