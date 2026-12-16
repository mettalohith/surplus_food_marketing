import multer from 'multer';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import { ingestKnowledgeDocument } from '../services/documentIngestionService.js';
import { deleteDocumentFromVectorStore } from '../services/vectorSearchService.js';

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

  if (!req.file && !rawText) {
    throw new AppError('Upload a PDF/TXT/MD file or provide rawText content.', 400);
  }

  const result = await ingestKnowledgeDocument({
    title: String(title).trim(),
    fileName: req.file?.originalname || `${title.toLowerCase().replace(/\s+/g, '-')}.txt`,
    sourceUrl,
    category,
    isOfficialGuidance: isOfficialGuidance === true || isOfficialGuidance === 'true',
    uploadedBy: req.user._id,
    rawText,
    fileBuffer: req.file?.buffer,
    mimeType: req.file?.mimetype,
  });

  return sendSuccess(res, 201, 'Knowledge base document ingested and indexed', result);
});

export const getKnowledgeDocuments = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const query = category ? { category } : {};
  const documents = await KnowledgeDocument.find(query)
    .populate('uploadedBy', 'name email')
    .sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Knowledge base documents retrieved', { documents });
});

export const deleteKnowledgeDocument = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) {
    throw new AppError('Knowledge document not found.', 404);
  }

  await DocumentChunk.deleteMany({ documentId: doc._id });
  await deleteDocumentFromVectorStore(doc._id);
  await doc.deleteOne();

  return sendSuccess(res, 200, 'Knowledge base document and vectors removed', {});
});
