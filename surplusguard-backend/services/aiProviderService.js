import { AppError } from '../utils/apiResponse.js';

const DEFAULT_TIMEOUT_MS = 25000;

export const getConfiguredProvider = () => {
  const preferred = (process.env.LLM_PROVIDER || '').toLowerCase();
  if (preferred === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (preferred === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
};

export const isLLMConfigured = () => Boolean(getConfiguredProvider());

const fetchWithTimeout = async (url, options, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AppError('AI provider request timed out. Please try again.', 504);
    }
    throw new AppError('Failed to reach AI provider service.', 502);
  } finally {
    clearTimeout(timer);
  }
};

export const parseJSONFromLLM = (rawText) => {
  if (!rawText) throw new AppError('Empty response from AI provider.', 502);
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
    throw new AppError('AI provider returned non-JSON structured output.', 502);
  }
};

/**
 * Generate text completion using Google Gemini or OpenAI REST APIs.
 */
export const generateText = async ({
  systemPrompt,
  messages = [],
  temperature = 0.2,
  maxTokens = 1024,
  jsonMode = false,
}) => {
  const provider = getConfiguredProvider();
  if (!provider) {
    throw new AppError(
      'AI LLM service is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in backend .env.',
      503
    );
  }

  if (provider === 'gemini') {
    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
    const candidateModels = [...new Set([primaryModel, 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3-flash-preview'])];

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
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.status === 429) {
        throw new AppError('AI provider rate limit reached. Please wait a moment and retry.', 429);
      }
      const data = await res.json();
      if (res.ok) {
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
        return { text, provider: 'gemini', model };
      }

      lastError = new AppError(data?.error?.message || 'Gemini API request failed.', res.status >= 500 ? 502 : 400);
      if (res.status !== 503 && res.status !== 404) {
        throw lastError;
      }
    }

    throw lastError || new AppError('Gemini API request failed.', 502);
  }

  // OpenAI provider
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const url = 'https://api.openai.com/v1/chat/completions';

  const openaiMessages = [];
  if (systemPrompt) openaiMessages.push({ role: 'system', content: systemPrompt });
  for (const m of messages) {
    openaiMessages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content });
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: openaiMessages,
      temperature,
      max_tokens: maxTokens,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  if (res.status === 429) {
    throw new AppError('AI provider rate limit reached. Please wait a moment and retry.', 429);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new AppError(data?.error?.message || 'OpenAI API request failed.', res.status >= 500 ? 502 : 400);
  }

  const text = data?.choices?.[0]?.message?.content || '';
  return { text, provider: 'openai', model };
};

/**
 * Analyze an uploaded food photograph using a vision-capable LLM.
 */
export const analyzeImageWithPrompt = async ({
  imageBuffer,
  mimeType,
  systemPrompt,
  userPrompt,
  jsonMode = true,
}) => {
  const provider = getConfiguredProvider();
  if (!provider) {
    throw new AppError(
      'Vision AI service is not configured. Set GEMINI_API_KEY or OPENAI_API_KEY in backend .env.',
      503
    );
  }

  const base64Data = imageBuffer.toString('base64');

  if (provider === 'gemini') {
    const model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data?.error?.message || 'Gemini Vision request failed.', 502);
    }
    return {
      text: data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '',
      provider: 'gemini',
    };
  }

  const model = process.env.OPENAI_VISION_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        {
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}` } },
          ],
        },
      ],
      temperature: 0.2,
      max_tokens: 1024,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new AppError(data?.error?.message || 'OpenAI Vision request failed.', 502);
  }
  return {
    text: data?.choices?.[0]?.message?.content || '',
    provider: 'openai',
  };
};
