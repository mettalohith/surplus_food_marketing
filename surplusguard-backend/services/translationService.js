import crypto from 'crypto';
import TranslationCache from '../models/TranslationCache.js';
import { AppError } from '../utils/apiResponse.js';
import { generateText, parseJSONFromLLM } from './aiProviderService.js';

const TARGET_LANGUAGES = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
};

const hashText = (text) => crypto.createHash('sha256').update(text).digest('hex');

/**
 * Translate text into English, Telugu, or Hindi while preserving numeric figures,
 * currency amounts, and dates, and storing results in TranslationCache.
 */
export const translateText = async ({ text, targetLanguage = 'en' }) => {
  if (!TARGET_LANGUAGES[targetLanguage]) {
    throw new AppError('Unsupported language. Supported languages: en, te, hi.', 400);
  }

  const cleanSource = String(text || '').trim();
  if (!cleanSource) {
    return { translatedText: '', originalText: '', targetLanguage, cached: true };
  }

  const sourceHash = hashText(cleanSource);
  const existing = await TranslationCache.findOne({ sourceHash, targetLanguage });
  if (existing) {
    return {
      translatedText: existing.translatedText,
      originalText: cleanSource,
      targetLanguage,
      cached: true,
    };
  }

  const systemPrompt = `You are a precise translator for SurplusGuard.
Translate the given text into ${TARGET_LANGUAGES[targetLanguage]}.
CRITICAL RULES:
1. Preserve all numbers, prices (₹ amounts), quantities, units, and dates exactly.
2. Do not add or omit food safety claims.
3. Return ONLY JSON: { "translatedText": "..." }`;

  const response = await generateText({
    systemPrompt,
    messages: [{ role: 'user', content: cleanSource }],
    temperature: 0.1,
    maxTokens: 600,
    jsonMode: true,
  });

  const parsed = parseJSONFromLLM(response.text);
  const translatedText = String(parsed.translatedText || '').trim();
  if (!translatedText) {
    throw new AppError('Translation provider returned empty output.', 502);
  }

  await TranslationCache.findOneAndUpdate(
    { sourceHash, targetLanguage },
    { sourceHash, sourceText: cleanSource, targetLanguage, translatedText },
    { upsert: true, new: true }
  );

  return {
    translatedText,
    originalText: cleanSource,
    targetLanguage,
    cached: false,
  };
};

/**
 * Translate multiple text fields (e.g. foodName and description) without altering allergens, prices, or quantities.
 */
export const translateListingFields = async ({ foodName, description, targetLanguage }) => {
  if (targetLanguage === 'en' && !foodName && !description) {
    return { foodName, description };
  }

  const [nameRes, descRes] = await Promise.all([
    foodName ? translateText({ text: foodName, targetLanguage }) : Promise.resolve(null),
    description ? translateText({ text: description, targetLanguage }) : Promise.resolve(null),
  ]);

  return {
    foodName: nameRes ? nameRes.translatedText : foodName,
    description: descRes ? descRes.translatedText : description,
    originalFoodName: foodName,
    originalDescription: description,
    targetLanguage,
  };
};
