import { AppError } from '../utils/apiResponse.js';

const DEFAULT_TIMEOUT_MS = 25000;

export const getSanitizedGeminiApiKey = () =>
  String(process.env.GEMINI_API_KEY || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

export const hasValidGeminiKeyFormat = (key = getSanitizedGeminiApiKey()) =>
  /^[A-Za-z0-9._-]{20,}$/.test(key);

export const getConfiguredProvider = () => {
  return getSanitizedGeminiApiKey() ? 'gemini' : null;
};

export const isLLMConfigured = () => Boolean(getSanitizedGeminiApiKey());

export const classifyGeminiFailure = (status, data, context = 'generation') => {
  const rawMessage = String(data?.error?.message || '');
  const lower = rawMessage.toLowerCase();
  const errorReason = String(data?.error?.details?.[0]?.reason || '').toUpperCase();

  if (
    status === 401 ||
    errorReason === 'API_KEY_INVALID' ||
    lower.includes('api key not valid') ||
    lower.includes('api key invalid') ||
    lower.includes('invalid api key')
  ) {
    console.error(`[Gemini ${context}] Authentication failed (HTTP ${status})`);
    return {
      authFailure: true,
      retryableModel: false,
      appError: new AppError(
        'Gemini authentication failed. Please check the server configuration.',
        502,
        null,
        'AI_PROVIDER_AUTH_FAILED'
      ),
      category: 'invalid_key',
    };
  }

  if (status === 403 || lower.includes('permission') || lower.includes('not been used') || lower.includes('disabled')) {
    console.error(`[Gemini ${context}] Permission/API access error (HTTP ${status})`);
    return {
      authFailure: true,
      retryableModel: false,
      appError: new AppError(
        'Gemini authentication failed. Please check the server configuration.',
        502,
        null,
        'AI_PROVIDER_CONFIG_ERROR'
      ),
      category: 'permission_denied',
    };
  }

  if (status === 429) {
    console.error(`[Gemini ${context}] Rate limit exceeded (HTTP 429)`);
    return {
      authFailure: false,
      retryableModel: false,
      appError: new AppError(
        'The AI assistant is temporarily busy. Please try again.',
        429,
        null,
        'AI_PROVIDER_RATE_LIMITED'
      ),
      category: 'rate_limit',
    };
  }

  if (status === 404 || lower.includes('is not found') || lower.includes('not supported')) {
    console.error(`[Gemini ${context}] Configured model unavailable (HTTP ${status})`);
    return {
      authFailure: false,
      retryableModel: true,
      appError: new AppError(
        'Configured Gemini model is unavailable. Please verify GEMINI_MODEL.',
        503,
        null,
        'AI_PROVIDER_UNAVAILABLE'
      ),
      category: 'model_not_found',
    };
  }

  console.error(`[Gemini ${context}] Request failed (HTTP ${status})`);
  return {
    authFailure: false,
    retryableModel: status >= 500,
    appError: new AppError(
      'Unable to connect to the AI service. Please retry.',
      503,
      null,
      'AI_PROVIDER_UNAVAILABLE'
    ),
    category: 'provider_error',
  };
};

const fetchWithTimeout = async (url, options, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AppError('Unable to connect to the AI service. Please retry.', 503, null, 'AI_PROVIDER_UNAVAILABLE');
    }
    throw new AppError('Unable to connect to the AI service. Please retry.', 503, null, 'AI_PROVIDER_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
};

export const parseJSONFromLLM = (rawText) => {
  if (!rawText) throw new AppError('Empty response from Gemini AI.', 502);
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new AppError('Gemini AI returned non-JSON structured output.', 502);
  }
};

/**
 * Generate text completion exclusively via Google Gemini REST API.
 */
export const generateText = async ({
  systemPrompt,
  messages = [],
  temperature = 0.2,
  maxTokens = 1024,
  jsonMode = false,
}) => {
  const apiKey = getSanitizedGeminiApiKey();
  if (!apiKey) {
    throw new AppError('AI assistant configuration is incomplete.', 502, null, 'AI_PROVIDER_CONFIG_ERROR');
  }

  const primaryModel = (process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite').trim();
  const candidateModels = [
    ...new Set([
      primaryModel,
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-2.0-flash',
      'gemini-2.5-flash',
    ]),
  ];

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const body = {
    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  let lastError = null;
  for (const model of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
      return { text, provider: 'gemini', model };
    }

    const classified = classifyGeminiFailure(res.status, data, 'generateContent');
    lastError = classified.appError;
    if (classified.authFailure || !classified.retryableModel) {
      throw classified.appError;
    }
  }

  throw lastError || new AppError('Unable to connect to the AI service. Please retry.', 503, null, 'AI_PROVIDER_UNAVAILABLE');
};

/**
 * Analyze an uploaded food photograph using Google Gemini multimodal vision.
 */
export const analyzeImageWithPrompt = async ({
  imageBuffer,
  mimeType,
  systemPrompt,
  userPrompt,
  jsonMode = true,
}) => {
  const apiKey = getSanitizedGeminiApiKey();
  if (!apiKey) {
    throw new AppError('AI assistant configuration is incomplete.', 502, null, 'AI_PROVIDER_CONFIG_ERROR');
  }

  const base64Data = imageBuffer.toString('base64');
  const primaryModel = (
    process.env.GEMINI_VISION_MODEL ||
    process.env.GEMINI_MODEL ||
    'gemini-3.1-flash-lite'
  ).trim();
  const candidateModels = [
    ...new Set([
      primaryModel,
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-2.0-flash',
      'gemini-2.5-flash',
    ]),
  ];

  const payloadBody = JSON.stringify({
    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
    contents: [
      {
        role: 'user',
        parts: [
          { text: userPrompt },
          { inlineData: { mimeType, data: base64Data } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1024,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  });

  let lastError = null;
  for (const model of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payloadBody,
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return {
        text: data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '',
        provider: 'gemini',
        model,
      };
    }

    const classified = classifyGeminiFailure(res.status, data, 'vision');
    lastError = classified.appError;
    if (classified.authFailure || !classified.retryableModel) {
      throw classified.appError;
    }
  }

  throw lastError || new AppError('Unable to connect to the AI service. Please retry.', 503, null, 'AI_PROVIDER_UNAVAILABLE');
};

/**
 * Verify live Gemini API key presence, client connectivity, and model availability
 * without returning or logging any secret material.
 */
export const verifyGeminiAuth = async () => {
  const apiKey = getSanitizedGeminiApiKey();
  const configuredModel = (process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite').trim();
  const embeddingModel = (process.env.EMBEDDING_MODEL || 'gemini-embedding-001').trim();

  if (!apiKey) {
    return {
      keyConfigured: false,
      keyFormatValid: false,
      model: configuredModel,
      embeddingModel,
      authStatus: 'missing_key',
      generateTestPassed: false,
      embeddingTestPassed: false,
      diagnosticMessage: 'AI assistant configuration is incomplete.',
    };
  }

  const keyFormatValid = hasValidGeminiKeyFormat(apiKey);
  try {
    const res = await generateText({
      systemPrompt: 'Health diagnostic check. Reply with OK.',
      messages: [{ role: 'user', content: 'OK' }],
      temperature: 0,
      maxTokens: 12,
    });

    return {
      keyConfigured: true,
      keyFormatValid,
      model: res.model || configuredModel,
      embeddingModel,
      authStatus: 'ok',
      generateTestPassed: true,
      embeddingTestPassed: null,
      diagnosticMessage: `Gemini authentication verified using model ${res.model || configuredModel}.`,
    };
  } catch (err) {
    let authStatus = 'network_error';
    if (err.code === 'AI_PROVIDER_AUTH_FAILED') authStatus = 'invalid_key';
    else if (err.code === 'AI_PROVIDER_CONFIG_ERROR') authStatus = 'permission_denied';
    else if (err.code === 'AI_PROVIDER_RATE_LIMITED') authStatus = 'rate_limited';
    else if (err.message?.toLowerCase().includes('model')) authStatus = 'model_not_found';

    return {
      keyConfigured: true,
      keyFormatValid,
      model: configuredModel,
      embeddingModel,
      authStatus,
      generateTestPassed: false,
      embeddingTestPassed: false,
      diagnosticMessage: err.message,
    };
  }
};
