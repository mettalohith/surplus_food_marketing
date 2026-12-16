import DocumentChunk from '../models/DocumentChunk.js';

const QDRANT_COLLECTION = process.env.QDRANT_COLLECTION || 'surplusguard_knowledge';

export const getVectorBackendType = () => {
  if (process.env.QDRANT_URL) return 'qdrant';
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

const qdrantHeaders = () => {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.QDRANT_API_KEY) {
    headers['api-key'] = process.env.QDRANT_API_KEY;
  }
  return headers;
};

/**
 * Upsert chunk vectors to external Qdrant collection when QDRANT_URL is configured.
 * MongoDB DocumentChunk always keeps canonical records and embeddings as well.
 */
export const upsertChunksToVectorStore = async (chunkDocs = []) => {
  if (!process.env.QDRANT_URL || chunkDocs.length === 0) return;

  const baseUrl = process.env.QDRANT_URL.replace(/\/$/, '');
  const vectorSize = chunkDocs[0].embedding.length;

  await fetch(`${baseUrl}/collections/${QDRANT_COLLECTION}`, {
    method: 'PUT',
    headers: qdrantHeaders(),
    body: JSON.stringify({
      vectors: { size: vectorSize, distance: 'Cosine' },
    }),
  }).catch(() => {});

  const points = chunkDocs.map((c) => ({
    id: c._id.toString(),
    vector: c.embedding,
    payload: {
      documentId: c.documentId.toString(),
      documentName: c.documentName,
      sourceUrl: c.sourceUrl,
      pageNumber: c.pageNumber,
      category: c.category,
      isOfficialGuidance: c.isOfficialGuidance,
      content: c.content,
    },
  }));

  await fetch(`${baseUrl}/collections/${QDRANT_COLLECTION}/points?wait=true`, {
    method: 'PUT',
    headers: qdrantHeaders(),
    body: JSON.stringify({ points }),
  });
};

export const deleteDocumentFromVectorStore = async (documentId) => {
  if (!process.env.QDRANT_URL) return;
  const baseUrl = process.env.QDRANT_URL.replace(/\/$/, '');
  await fetch(`${baseUrl}/collections/${QDRANT_COLLECTION}/points/delete?wait=true`, {
    method: 'POST',
    headers: qdrantHeaders(),
    body: JSON.stringify({
      filter: {
        must: [{ key: 'documentId', match: { value: String(documentId) } }],
      },
    }),
  }).catch(() => {});
};

/**
 * Perform semantic similarity vector search across stored document embeddings.
 */
export const searchSimilarChunks = async ({
  queryEmbedding,
  category = null,
  topK = 5,
  minScore = 0.25,
}) => {
  const mode = getVectorBackendType();

  if (mode === 'qdrant') {
    const baseUrl = process.env.QDRANT_URL.replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/collections/${QDRANT_COLLECTION}/points/search`, {
      method: 'POST',
      headers: qdrantHeaders(),
      body: JSON.stringify({
        vector: queryEmbedding,
        limit: topK,
        with_payload: true,
        score_threshold: minScore,
        ...(category
          ? { filter: { must: [{ key: 'category', match: { value: category } }] } }
          : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return (data.result || []).map((r) => ({
        ...r.payload,
        score: Number((r.score || 0).toFixed(4)),
      }));
    }
  }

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
      // Fall back to exact dense cosine similarity over stored embedding vectors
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
