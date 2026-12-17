import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';
import {
  handleUserChat,
  getUserConversations,
  getConversationMessages,
} from '../services/aiAssistantService.js';
import { answerWithRAG } from '../services/ragService.js';
import { analyzeFoodPhotograph } from '../services/foodImageRecognitionService.js';
import { parseVoiceListing } from '../services/speechToTextService.js';
import { translateText, translateListingFields } from '../services/translationService.js';
import {
  getPersonalizedRecommendations,
  getUserPreferences,
  upsertUserPreferences,
} from '../services/recommendationService.js';
import {
  isLLMConfigured,
  getConfiguredProvider,
  hasValidGeminiKeyFormat,
  verifyGeminiAuth,
} from '../services/aiProviderService.js';
import { getVectorBackendType } from '../services/vectorSearchService.js';
import KnowledgeDocument from '../models/KnowledgeDocument.js';

export const getAIStatus = asyncHandler(async (_req, res) => {
  return sendSuccess(res, 200, 'AI subsystem configuration status', {
    llmConfigured: isLLMConfigured(),
    keyFormatValid: hasValidGeminiKeyFormat(),
    provider: getConfiguredProvider(),
    model: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
    embeddingModel: (process.env.EMBEDDING_MODEL || 'gemini-embedding-001').trim(),
    vectorBackend: getVectorBackendType(),
  });
});

export const testGeminiAuthentication = asyncHandler(async (_req, res) => {
  const diagnostic = await verifyGeminiAuth();
  return sendSuccess(
    res,
    diagnostic.authStatus === 'ok' ? 200 : 200,
    diagnostic.diagnosticMessage,
    diagnostic
  );
});

export const getSafetySources = asyncHandler(async (_req, res) => {
  const sources = await KnowledgeDocument.find({ status: 'indexed' })
    .select('title category sourceUrl isOfficialGuidance chunkCount createdAt')
    .sort({ isOfficialGuidance: -1, createdAt: -1 });
  return sendSuccess(res, 200, 'Indexed knowledge base sources retrieved', { sources });
});

export const chatWithAssistant = asyncHandler(async (req, res) => {
  const { conversationId, message, mode = 'assistant', language = 'en', history = [] } = req.body;

  if (!message || !String(message).trim()) {
    throw new AppError('Message is required.', 400);
  }
  if (String(message).trim().length > 2000) {
    throw new AppError('Question cannot exceed 2000 characters.', 400);
  }

  if (req.user) {
    const result = await handleUserChat({
      user: req.user,
      conversationId,
      message,
      mode,
      language,
    });
    return sendSuccess(res, 200, 'SurplusGuard AI response generated', result);
  }

  // Guest Q&A without private conversation persistence
  const ragResult = await answerWithRAG({
    question: String(message).trim(),
    role: 'guest',
    mode,
    history: Array.isArray(history) ? history : [],
    language,
  });

  return sendSuccess(res, 200, 'SurplusGuard AI response generated', {
    conversation: null,
    assistantMessage: {
      sender: 'assistant',
      content: ragResult.answer,
      language,
      citations: ragResult.citations,
      groundedInKnowledgeBase: ragResult.groundedInKnowledgeBase,
      createdAt: new Date().toISOString(),
    },
  });
});

export const askFoodSafetyAdvisor = asyncHandler(async (req, res) => {
  const { question, language = 'en' } = req.body;
  if (!question || !String(question).trim()) {
    throw new AppError('Question is required.', 400);
  }
  if (String(question).trim().length > 2000) {
    throw new AppError('Question cannot exceed 2000 characters.', 400);
  }

  const ragResult = await answerWithRAG({
    question: String(question).trim(),
    role: req.user?.role || 'guest',
    mode: 'food_safety_advisor',
    language,
  });

  return sendSuccess(res, 200, 'Food Safety Advisor guidance retrieved', {
    answer: ragResult.answer,
    citations: ragResult.citations,
    groundedInKnowledgeBase: ragResult.groundedInKnowledgeBase,
    safetyNotice:
      'Guidance is informational only. SurplusGuard AI does not certify food as safe or approve listings automatically.',
  });
});

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await getUserConversations(req.user._id);
  return sendSuccess(res, 200, 'Conversations retrieved', { conversations });
});

export const getConversation = asyncHandler(async (req, res) => {
  const result = await getConversationMessages(req.params.id, req.user._id);
  return sendSuccess(res, 200, 'Conversation messages retrieved', result);
});

export const analyzeFoodImage = asyncHandler(async (req, res) => {
  const suggestions = await analyzeFoodPhotograph(req.file);
  return sendSuccess(res, 200, 'AI food photograph analysis complete', { suggestions });
});

export const processVoiceListing = asyncHandler(async (req, res) => {
  const { transcript, languageHint } = req.body;
  const result = await parseVoiceListing({
    transcript,
    languageHint,
  });
  return sendSuccess(res, 200, 'Voice food listing parsed into structured fields', result);
});

export const translateContent = asyncHandler(async (req, res) => {
  const { text, foodName, description, targetLanguage = 'en' } = req.body;

  if (foodName || description) {
    const translated = await translateListingFields({
      foodName,
      description,
      targetLanguage,
    });
    return sendSuccess(res, 200, 'Listing content translated', translated);
  }

  if (!text) {
    throw new AppError('Provide text or foodName/description to translate.', 400);
  }

  const result = await translateText({ text, targetLanguage });
  return sendSuccess(res, 200, 'Content translated', result);
});

export const getRecommendations = asyncHandler(async (req, res) => {
  const result = await getPersonalizedRecommendations({
    user: req.user || null,
    query: req.query,
  });
  return sendSuccess(res, 200, 'Personalized recommendations retrieved', result);
});

export const getPreferences = asyncHandler(async (req, res) => {
  const preferences = await getUserPreferences(req.user._id);
  return sendSuccess(res, 200, 'Food preferences retrieved', { preferences });
});

export const updatePreferences = asyncHandler(async (req, res) => {
  const preferences = await upsertUserPreferences(req.user._id, req.body);
  return sendSuccess(res, 200, 'Food preferences updated', { preferences });
});
