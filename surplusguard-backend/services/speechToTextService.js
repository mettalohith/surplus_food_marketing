import { AppError } from '../utils/apiResponse.js';
import { generateText, getConfiguredProvider, parseJSONFromLLM } from './aiProviderService.js';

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
 * Transcribe uploaded audio buffer via OpenAI Whisper or Gemini audio input when provided.
 */
export const transcribeAudioBuffer = async (file, languageHint = '') => {
  const provider = getConfiguredProvider();
  const sttKey = process.env.SPEECH_TO_TEXT_API_KEY || process.env.OPENAI_API_KEY;

  if (sttKey && (provider === 'openai' || process.env.SPEECH_TO_TEXT_API_KEY)) {
    const form = new FormData();
    const blob = new Blob([file.buffer], { type: file.mimetype || 'audio/webm' });
    form.append('file', blob, file.originalname || 'voice.webm');
    form.append('model', process.env.SPEECH_TO_TEXT_MODEL || 'whisper-1');
    if (languageHint && ['en', 'te', 'hi'].includes(languageHint)) {
      form.append('language', languageHint);
    }

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sttKey}` },
      body: form,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data?.error?.message || 'Speech-to-text transcription failed.', 502);
    }
    return data.text || '';
  }

  if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Transcribe the spoken audio accurately in its original language (English, Telugu, or Hindi). Return only the transcript text.',
              },
              {
                inlineData: {
                  mimeType: file.mimetype || 'audio/webm',
                  data: file.buffer.toString('base64'),
                },
              },
            ],
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data?.error?.message || 'Gemini audio transcription failed.', 502);
    }
    return data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  }

  throw new AppError(
    'Speech-to-text service is not configured. Set GEMINI_API_KEY or SPEECH_TO_TEXT_API_KEY / OPENAI_API_KEY in backend .env, or use browser speech recognition.',
    503
  );
};

/**
 * Extract structured food listing fields from multilingual voice transcript (English, Telugu, Hindi).
 * Strictly never invents missing values.
 */
export const parseVoiceListing = async ({ transcript, audioFile, languageHint = '' }) => {
  let finalTranscript = String(transcript || '').trim();

  if (!finalTranscript && audioFile) {
    finalTranscript = await transcribeAudioBuffer(audioFile, languageHint);
  }

  if (!finalTranscript) {
    throw new AppError('Provide either a voice audio file or recognized speech transcript.', 400);
  }

  const systemPrompt = `You extract structured surplus food listing fields from a restaurant's spoken text in English, Telugu, or Hindi.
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
    messages: [{ role: 'user', content: `Spoken input: "${finalTranscript}"` }],
    temperature: 0,
    maxTokens: 600,
    jsonMode: true,
  });

  const parsed = parseJSONFromLLM(response.text);

  const structured = {
    transcript: finalTranscript,
    detectedLanguage: ['en', 'te', 'hi'].includes(parsed.detectedLanguage)
      ? parsed.detectedLanguage
      : languageHint || 'en',
    foodName: parsed.foodName ? String(parsed.foodName).trim() : null,
    category: VALID_CATEGORIES.includes(parsed.category) ? parsed.category : null,
    quantityAvailable:
      typeof parsed.quantityAvailable === 'number' && parsed.quantityAvailable > 0
        ? parsed.quantityAvailable
        : null,
    quantityUnit: VALID_UNITS.includes(parsed.quantityUnit) ? parsed.quantityUnit : null,
    listingType: ['discounted', 'donation'].includes(parsed.listingType)
      ? parsed.listingType
      : null,
    discountedPrice:
      typeof parsed.discountedPrice === 'number' && parsed.discountedPrice >= 0
        ? parsed.discountedPrice
        : null,
    originalPrice:
      typeof parsed.originalPrice === 'number' && parsed.originalPrice > 0
        ? parsed.originalPrice
        : null,
    preparationDateTime: parsed.preparationDateTime || null,
    pickupDeadline: parsed.pickupDeadline || null,
    description: parsed.description ? String(parsed.description).trim() : null,
  };

  const missingFields = [];
  if (!structured.foodName) missingFields.push('foodName');
  if (!structured.category) missingFields.push('category');
  if (!structured.quantityAvailable) missingFields.push('quantityAvailable');
  if (!structured.listingType) missingFields.push('listingType');
  if (structured.listingType === 'discounted' && !structured.originalPrice) {
    missingFields.push('originalPrice');
  }
  if (!structured.preparationDateTime) missingFields.push('preparationDateTime');
  if (!structured.pickupDeadline) missingFields.push('pickupDeadline');
  missingFields.push('foodSafetyDeclaration');

  return {
    ...structured,
    missingFields,
    requiresManualConfirmation: true,
  };
};
