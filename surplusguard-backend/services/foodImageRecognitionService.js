import { AppError } from '../utils/apiResponse.js';
import { analyzeImageWithPrompt, parseJSONFromLLM } from './aiProviderService.js';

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

const normalizeCategory = (raw) => {
  const lower = String(raw || '').toLowerCase().trim();
  if (VALID_CATEGORIES.includes(lower)) return lower;
  if (lower.includes('biryani') || lower.includes('rice')) return 'biryani';
  if (lower.includes('meal') || lower.includes('thali') || lower.includes('curry')) return 'meals';
  if (lower.includes('idli') || lower.includes('dosa') || lower.includes('breakfast')) return 'breakfast';
  if (lower.includes('cake') || lower.includes('bread') || lower.includes('bakery') || lower.includes('puff')) return 'bakery';
  if (lower.includes('snack') || lower.includes('samosa')) return 'snacks';
  if (lower.includes('dessert') || lower.includes('sweet')) return 'desserts';
  if (lower.includes('drink') || lower.includes('beverage')) return 'beverages';
  return 'other';
};

export const analyzeFoodPhotograph = async (file) => {
  if (!file || !file.buffer) {
    throw new AppError('A food photograph file is required for AI image analysis.', 400);
  }

  const systemPrompt = `You are a culinary visual assistant for SurplusGuard.
Analyze the uploaded food photograph and return ONLY a JSON object with:
{
  "foodName": string,
  "category": one of ["meals", "biryani", "breakfast", "bakery", "snacks", "desserts", "beverages", "groceries", "other"],
  "description": string (concise, 1-2 sentences based only on visible appearance),
  "tags": string[],
  "possibleVisibleIngredients": string[] (ONLY clearly visible items),
  "dietarySuggestion": "vegetarian" | "non-vegetarian" | "uncertain"
}
CRITICAL SAFETY RULES:
- Do NOT claim to identify hidden ingredients.
- Do NOT infer or list allergens from an image.
- Do NOT claim the food is safe, fresh, or fit for consumption.
- Only return "vegetarian" or "non-vegetarian" if visually clear; otherwise return "uncertain".`;

  const response = await analyzeImageWithPrompt({
    imageBuffer: file.buffer,
    mimeType: file.mimetype,
    systemPrompt,
    userPrompt: 'Analyze this food photograph and return the JSON suggestions.',
    jsonMode: true,
  });

  const parsed = parseJSONFromLLM(response.text);

  return {
    foodName: String(parsed.foodName || '').trim(),
    category: normalizeCategory(parsed.category),
    description: String(parsed.description || '').trim(),
    tags: Array.isArray(parsed.tags) ? parsed.tags.map((t) => String(t).trim()).slice(0, 8) : [],
    possibleVisibleIngredients: Array.isArray(parsed.possibleVisibleIngredients)
      ? parsed.possibleVisibleIngredients.map((i) => String(i).trim()).slice(0, 10)
      : [],
    dietarySuggestion: ['vegetarian', 'non-vegetarian', 'uncertain'].includes(parsed.dietarySuggestion)
      ? parsed.dietarySuggestion
      : 'uncertain',
    requiresManualVerification: true,
    disclaimer:
      'AI suggestions are visual estimates only and cannot detect hidden ingredients, allergens, or food safety. Please review, edit, and confirm all details before publishing.',
  };
};
