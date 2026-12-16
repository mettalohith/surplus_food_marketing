import { AppError } from '../utils/apiResponse.js';
import { getConfiguredProvider } from './aiProviderService.js';

export const generateEmbedding = async (text) => {
  const provider = getConfiguredProvider();
  if (!provider) {
    throw new AppError(
      'Embedding service is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in backend .env.',
      503
    );
  }

  const cleanText = String(text || '').trim().slice(0, 8000);
  if (!cleanText) {
    throw new AppError('Cannot generate embedding for empty text.', 400);
  }

  if (provider === 'gemini') {
    const model = process.env.EMBEDDING_MODEL || 'gemini-embedding-001';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${process.env.GEMINI_API_KEY}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: { parts: [{ text: cleanText }] },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data?.error?.message || 'Gemini embedding failed.', 502);
    }
    const values = data?.embedding?.values;
    if (!Array.isArray(values) || values.length === 0) {
      throw new AppError('Invalid embedding response from Gemini.', 502);
    }
    return values;
  }

  const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      input: cleanText,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new AppError(data?.error?.message || 'OpenAI embedding failed.', 502);
  }
  const values = data?.data?.[0]?.embedding;
  if (!Array.isArray(values) || values.length === 0) {
    throw new AppError('Invalid embedding response from OpenAI.', 502);
  }
  return values;
};

export const generateEmbeddingsBatch = async (texts = []) => {
  const vectors = [];
  for (const t of texts) {
    vectors.push(await generateEmbedding(t));
  }
  return vectors;
};
