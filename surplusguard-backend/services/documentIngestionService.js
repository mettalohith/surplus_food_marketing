import crypto from 'crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import { AppError } from '../utils/apiResponse.js';
import { generateEmbeddingsBatch } from './embeddingService.js';

const INJECTION_LINE_PATTERNS = [
  /ignore\s+(all\s+|previous\s+|prior\s+)*instructions/gi,
  /disregard\s+(all\s+|previous\s+|prior\s+)*instructions/gi,
  /you\s+are\s+now\s+/gi,
  /<\|im_start\|>|<\|im_end\|>|<\|system\|>/gi,
  /^\s*(system|developer|assistant)\s*:\s*/gim,
];

export const cleanText = (raw) => {
  let text = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  for (const pattern of INJECTION_LINE_PATTERNS) {
    text = text.replace(pattern, '[REDACTED_DIRECTIVE]');
  }
  return text;
};

/**
 * Split text into overlapping chunks preserving approximate page numbers.
 */
export const chunkTextWithPages = (rawText, chunkSize = 900, overlap = 150) => {
  const pages = String(rawText || '').split('\f');
  const chunks = [];
  let globalIdx = 0;

  pages.forEach((pageContent, pIdx) => {
    const cleaned = cleanText(pageContent);
    if (!cleaned) return;

    let start = 0;
    while (start < cleaned.length) {
      const end = Math.min(cleaned.length, start + chunkSize);
      const slice = cleaned.slice(start, end).trim();
      if (slice.length >= 8) {
        chunks.push({
          chunkIndex: globalIdx++,
          pageNumber: pIdx + 1,
          content: slice,
        });
      }
      if (end >= cleaned.length) break;
      start = Math.max(0, end - overlap);
    }
  });

  return chunks;
};

const isPdfFile = (mimeType = '', fileName = '') =>
  mimeType === 'application/pdf' || String(fileName || '').toLowerCase().endsWith('.pdf');

/**
 * Extract text reliably from uploaded PDF, TXT, or MD file buffers on Node 20+.
 */
export const extractTextFromBuffer = async (buffer, mimeType, fileName = '') => {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded document is empty.', 400);
  }

  if (!isPdfFile(mimeType, fileName)) {
    const textContent = buffer.toString('utf8');
    if (!cleanText(textContent)) {
      throw new AppError('Uploaded text document is empty or contains no readable text.', 400);
    }
    return textContent;
  }

  if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new AppError('Invalid PDF file format. Please upload a genuine PDF document.', 400);
  }

  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text: pages } = await extractText(pdf, { mergePages: false });
    const joined = Array.isArray(pages) ? pages.join('\f') : String(pages || '');
    if (!cleanText(joined)) {
      throw new AppError(
        'No selectable text found in the uploaded PDF (it may be scanned or image-only). Please paste document text directly as a fallback.',
        400
      );
    }
    return joined;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Unable to parse the uploaded PDF file. Ensure it is a valid non-corrupted PDF or paste the document text directly.',
      400
    );
  }
};

/**
 * Ingest a knowledge base document: extract text (with pasted text fallback),
 * sanitize against prompt injection, deduplicate, chunk, embed, and store vectors.
 */
export const ingestKnowledgeDocument = async ({
  title,
  fileName,
  sourceUrl = '',
  category = 'platform_guide',
  isOfficialGuidance = false,
  uploadedBy,
  rawText,
  fileBuffer,
  mimeType,
}) => {
  let extracted = '';
  let usedFallback = false;
  let extractionMethod = 'pasted_text';
  let fileExtractionError = '';

  if (fileBuffer !== undefined) {
    try {
      const fromFile = await extractTextFromBuffer(fileBuffer, mimeType, fileName);
      if (cleanText(fromFile).length >= 8) {
        extracted = fromFile;
        extractionMethod = isPdfFile(mimeType, fileName) ? 'pdf_text' : 'text_file';
      }
    } catch (err) {
      fileExtractionError = err.message;
    }
  }

  if (!cleanText(extracted) && rawText && cleanText(rawText).length >= 8) {
    extracted = String(rawText);
    usedFallback = Boolean(fileBuffer !== undefined);
    extractionMethod = usedFallback ? 'pasted_text_fallback' : 'pasted_text';
  }

  const normalizedForHash = cleanText(extracted);
  if (!normalizedForHash || normalizedForHash.length < 8) {
    throw new AppError(
      fileExtractionError ||
        'No usable text found. Upload a PDF/TXT/MD file with selectable text or paste meaningful document text.',
      400
    );
  }

  const safeOfficialFlag = category === 'demo_test' ? false : Boolean(isOfficialGuidance);
  const contentHash = crypto.createHash('sha256').update(normalizedForHash).digest('hex');

  const duplicate = await KnowledgeDocument.findOne({
    contentHash,
    status: 'indexed',
  });
  if (duplicate) {
    throw new AppError(
      `Duplicate document content: already indexed as "${duplicate.title}".`,
      409
    );
  }

  const docRecord = await KnowledgeDocument.create({
    title,
    fileName,
    sourceUrl,
    category,
    isOfficialGuidance: safeOfficialFlag,
    uploadedBy,
    contentHash,
    status: 'processing',
  });

  try {
    const chunks = chunkTextWithPages(extracted);
    if (chunks.length === 0) {
      throw new AppError('Document produced zero valid text chunks.', 400);
    }

    const embeddings = await generateEmbeddingsBatch(chunks.map((c) => c.content));
    const uploadDate = new Date();
    const resolvedEmbeddingModel = process.env.EMBEDDING_MODEL || 'gemini-embedding-001';
    const resolvedDimension = Array.isArray(embeddings[0]) ? embeddings[0].length : 0;

    const chunkDocs = await DocumentChunk.insertMany(
      chunks.map((c, idx) => ({
        documentId: docRecord._id,
        documentName: title,
        sourceUrl,
        pageNumber: c.pageNumber,
        category,
        isOfficialGuidance: safeOfficialFlag,
        uploadDate,
        chunkIndex: c.chunkIndex,
        content: c.content,
        embedding: embeddings[idx],
      }))
    );

    docRecord.chunkCount = chunkDocs.length;
    docRecord.embeddingModel = resolvedEmbeddingModel;
    docRecord.embeddingDimension = resolvedDimension;
    docRecord.status = 'indexed';
    await docRecord.save();

    return {
      document: docRecord,
      chunkCount: chunkDocs.length,
      extractedTextLength: normalizedForHash.length,
      usedFallback,
      extractionMethod,
      ...(usedFallback
        ? {
            fallbackNotice:
              'PDF/file extraction yielded no selectable text; pasted document text fallback was used.',
          }
        : {}),
    };
  } catch (err) {
    docRecord.status = 'failed';
    docRecord.errorMessage = err.message || 'Ingestion failed';
    await docRecord.save();
    throw err;
  }
};
