import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import { AppError } from '../utils/apiResponse.js';
import { generateEmbeddingsBatch } from './embeddingService.js';
import { upsertChunksToVectorStore } from './vectorSearchService.js';

export const cleanText = (raw) => {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
      if (slice.length > 20) {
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

/**
 * Extract text from uploaded PDF, TXT, or MD file buffer.
 */
export const extractTextFromBuffer = async (buffer, mimeType, fileName = '') => {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded document is empty.', 400);
  }

  const isPdf = mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    return buffer.toString('utf8');
  }

  try {
    const pdfParseModule = await import('pdf-parse/lib/pdf-parse.js').catch(() =>
      import('pdf-parse')
    );
    const pdfParse = pdfParseModule.default || pdfParseModule;
    const parsed = await pdfParse(buffer);
    if (!parsed?.text || !parsed.text.trim()) {
      throw new AppError('No extractable text found in the uploaded PDF.', 400);
    }
    return parsed.text;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'PDF text extraction failed. Ensure pdf-parse is installed and the PDF contains selectable text.',
      500
    );
  }
};

/**
 * Ingest a knowledge base document: extract text, chunk, embed, and store vectors.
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
  const docRecord = await KnowledgeDocument.create({
    title,
    fileName,
    sourceUrl,
    category,
    isOfficialGuidance: Boolean(isOfficialGuidance),
    uploadedBy,
    status: 'processing',
  });

  try {
    const extracted = rawText
      ? rawText
      : await extractTextFromBuffer(fileBuffer, mimeType, fileName);

    const chunks = chunkTextWithPages(extracted);
    if (chunks.length === 0) {
      throw new AppError('Document produced zero valid text chunks.', 400);
    }

    const embeddings = await generateEmbeddingsBatch(chunks.map((c) => c.content));
    const uploadDate = new Date();

    const chunkDocs = await DocumentChunk.insertMany(
      chunks.map((c, idx) => ({
        documentId: docRecord._id,
        documentName: title,
        sourceUrl,
        pageNumber: c.pageNumber,
        category,
        isOfficialGuidance: Boolean(isOfficialGuidance),
        uploadDate,
        chunkIndex: c.chunkIndex,
        content: c.content,
        embedding: embeddings[idx],
      }))
    );

    await upsertChunksToVectorStore(chunkDocs);

    docRecord.chunkCount = chunkDocs.length;
    docRecord.status = 'indexed';
    await docRecord.save();

    return { document: docRecord, chunkCount: chunkDocs.length };
  } catch (err) {
    docRecord.status = 'failed';
    docRecord.errorMessage = err.message || 'Ingestion failed';
    await docRecord.save();
    throw err;
  }
};
