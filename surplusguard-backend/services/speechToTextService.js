import { AppError } from '../utils/apiResponse.js';
import { generateText, parseJSONFromLLM } from './aiProviderService.js';

const VALID_CATEGORIES = [
  'meals',
  'biryani',
  'breakfast',
  'bakery',
  'snacks',
  'desserts',
  'beverages',
  'groceries',
  'other',
];

const VALID_UNITS = ['portions', 'plates', 'boxes', 'packs', 'kg', 'liters', 'pieces'];

/**
 * Extract structured food listing fields from multilingual Web Speech transcript (English, Telugu, Hindi)
 * using Google Gemini. Strictly never invents missing values.
 */
export const parseVoiceListing = async ({ transcript, languageHint = '' }) => {
  const finalTranscript = String(transcript || '').trim();
  if (!finalTranscript) {
    throw new AppError(
      'Speech transcript is required. Capture audio using the browser microphone or type your description.',
      400
    );
  }

  const systemPrompt = `You extract structured surplus food listing fields from a restaurant's spoken text in English, Telugu, or Hindi${
    languageHint ? ` (language hint: ${languageHint})` : ''
  }.
Return ONLY a JSON object:
{
  "detectedLanguage": "en" | "te" | "hi",
  "foodName": string | null,
  "category": one of ["meals", "biryani", "breakfast", "bakery", "snacks", "desserts", "beverages", "groceries", "other"] | null,
  "quantityAvailable": number | null,
  "quantityUnit": one of ["portions", "plates", "boxes", "packs", "kg", "liters", "pieces"] | null,
  "listingType": "discounted" | "donation" | null,
  "discountedPrice": number | null,
  "originalPrice": number | null,
  "preparationDateTime": string (ISO 8601) | null,
  "pickupDeadline": string (ISO 8601) | null,
  "description": string | null
}
STRICT RULES:
- Do NOT invent or guess any missing value. If a field is not explicitly stated in the speech, return null.
- If the speaker says "free" or "donate", set listingType to "donation" and discountedPrice to 0.
- If the speaker specifies a price (e.g. "60 rupees"), set listingType to "discounted" and discountedPrice to 60, leaving originalPrice null unless explicitly spoken.
- Current reference timestamp: ${new Date().toISOString()}.`;

  const response = await generateText({
    systemPrompt,
    messages: [{ role: 'user', content: finalTranscript }],
    temperature: 0.1,
    maxTokens: 500,
    jsonMode: true,
  });

  const parsed = parseJSONFromLLM(response.text);

  const normalized = {
    transcript: finalTranscript,
    detectedLanguage: ['en', 'te', 'hi'].includes(parsed.detectedLanguage)
      ? parsed.detectedLanguage
      : languageHint || 'en',
    foodName: parsed.foodName ? String(parsed.foodName).trim() : null,
    category: VALID_CATEGORIES.includes(parsed.category) ? parsed.category : null,
    quantityAvailable:
      parsed.quantityAvailable !== null &&
      parsed.quantityAvailable !== undefined &&
      !Number.isNaN(Number(parsed.quantityAvailable))
        ? Number(parsed.quantityAvailable)
        : null,
    quantityUnit: VALID_UNITS.includes(parsed.quantityUnit) ? parsed.quantityUnit : null,
    listingType: ['discounted', 'donation'].includes(parsed.listingType) ? parsed.listingType : null,
    discountedPrice:
      parsed.discountedPrice !== null &&
      parsed.discountedPrice !== undefined &&
      !Number.isNaN(Number(parsed.discountedPrice))
        ? Number(parsed.discountedPrice)
        : null,
    originalPrice:
      parsed.originalPrice !== null &&
      parsed.originalPrice !== undefined &&
      !Number.isNaN(Number(parsed.originalPrice))
        ? Number(parsed.originalPrice)
        : null,
    preparationDateTime: parsed.preparationDateTime || null,
    pickupDeadline: parsed.pickupDeadline || null,
    description: parsed.description ? String(parsed.description).trim() : finalTranscript,
  };

  const missingFields = [];
  if (!normalized.foodName) missingFields.push('foodName');
  if (!normalized.quantityAvailable) missingFields.push('quantityAvailable');
  if (!normalized.preparationDateTime) missingFields.push('preparationDateTime');
  if (!normalized.pickupDeadline) missingFields.push('pickupDeadline');
  if (normalized.listingType !== 'donation') {
    if (normalized.discountedPrice === null) missingFields.push('discountedPrice');
    if (normalized.originalPrice === null) missingFields.push('originalPrice');
  }

  return {
    ...normalized,
    missingFields,
    requiresManualReview: true,
  };
};
