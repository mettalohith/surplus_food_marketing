import DocumentChunk from '../models/DocumentChunk.js';

export const getVectorBackendType = () => {
  if ((process.env.VECTOR_SEARCH_MODE || '').toLowerCase() === 'atlas') return 'atlas';
  return 'cosine_vectors';
};

export const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
};

/**
 * Perform semantic similarity vector search across MongoDB-persisted DocumentChunk embeddings.
 * Supports MongoDB Atlas `$vectorSearch` when configured with fallback to exact MongoDB cosine similarity.
 */
export const searchSimilarChunks = async ({
  queryEmbedding,
  category = null,
  topK = 5,
  minScore = 0.25,
}) => {
  const mode = getVectorBackendType();

  if (mode === 'atlas') {
    try {
      const indexName = process.env.ATLAS_VECTOR_INDEX || 'surplusguard_vector_index';
      const pipeline = [
        {
          $vectorSearch: {
            index: indexName,
            path: 'embedding',
            queryVector: queryEmbedding,
            numCandidates: topK * 10,
            limit: topK,
            ...(category ? { filter: { category } } : {}),
          },
        },
        {
          $project: {
            documentId: 1,
            documentName: 1,
            sourceUrl: 1,
            pageNumber: 1,
            category: 1,
            isOfficialGuidance: 1,
            content: 1,
            score: { $meta: 'vectorSearchScore' },
          },
        },
      ];
      const results = await DocumentChunk.aggregate(pipeline);
      return results.filter((r) => (r.score || 0) >= minScore);
    } catch {
      // Fall back transparently to MongoDB cosine similarity over DocumentChunk.embedding
    }
  }

  const filter = category ? { category } : {};
  const chunks = await DocumentChunk.find(filter).lean();

  const scored = chunks
    .map((chunk) => ({
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      sourceUrl: chunk.sourceUrl,
      pageNumber: chunk.pageNumber,
      category: chunk.category,
      isOfficialGuidance: chunk.isOfficialGuidance,
      content: chunk.content,
      score: Number(cosineSimilarity(queryEmbedding, chunk.embedding).toFixed(4)),
    }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored;
};
