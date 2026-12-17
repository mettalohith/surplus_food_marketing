import { AppError } from '../utils/apiResponse.js';
import { classifyGeminiFailure, getSanitizedGeminiApiKey } from './aiProviderService.js';

export const generateEmbedding = async (text) => {
  const apiKey = getSanitizedGeminiApiKey();
  if (!apiKey) {
    throw new AppError('AI assistant configuration is incomplete.', 502, null, 'AI_PROVIDER_CONFIG_ERROR');
  }

  const cleanText = String(text || '').trim().slice(0, 8000);
  if (!cleanText) {
    throw new AppError('Cannot generate embedding for empty text.', 400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let res;
  try {
    const model = (process.env.EMBEDDING_MODEL || 'gemini-embedding-001').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(apiKey)}`;
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: { parts: [{ text: cleanText }] },
      }),
      signal: controller.signal,
    });
  } catch {
    throw new AppError('Unable to connect to the AI service. Please retry.', 503, null, 'AI_PROVIDER_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw classifyGeminiFailure(res.status, data, 'embedding').appError;
  }
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new AppError('Invalid embedding response from Gemini.', 502);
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
