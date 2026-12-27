import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let customGenerator = null;
let cachedClient = null;
let cachedKey = null;

/**
 * Allows automated tests to inject a deterministic mock Gemini generator
 * without requiring paid API calls. Pass null to restore real behavior.
 */
export function setGeminiGenerator(fn) {
  customGenerator = fn;
}

export function isGeminiConfigured() {
  if (customGenerator) return true;
  return Boolean(env.geminiApiKey && env.geminiApiKey.trim().length > 0);
}

export function getGeminiModel() {
  return env.geminiModel || 'gemini-2.5-flash';
}

function getClient() {
  const key = env.geminiApiKey?.trim();
  if (!key) return null;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new GoogleGenAI({ apiKey: key });
    cachedKey = key;
  }
  return cachedClient;
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Gemini request timed out');
      err.code = 'TIMEOUT';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Backend-only Gemini text generation wrapper with strict timeout & graceful fallback.
 * Never throws or leaks secrets on missing key / timeout / API outage.
 */
export async function generateGeminiText({
  prompt,
  systemInstruction,
  temperature = 0.3,
  timeoutMs = env.geminiTimeoutMs || 8000,
  responseMimeType,
}) {
  if (!isGeminiConfigured()) {
    return {
      available: false,
      reason: 'API_KEY_MISSING',
      model: getGeminiModel(),
      text: null,
    };
  }

  const model = getGeminiModel();

  try {
    const callPromise = customGenerator
      ? Promise.resolve(
          customGenerator({ prompt, systemInstruction, temperature, model, responseMimeType })
        )
      : (async () => {
          const ai = getClient();
          const config = {
            temperature,
          };
          if (systemInstruction) {
            config.systemInstruction = systemInstruction;
          }
          if (responseMimeType) {
            config.responseMimeType = responseMimeType;
          }
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config,
          });
          return response?.text || '';
        })();

    const text = await withTimeout(callPromise, timeoutMs);
    const trimmed = typeof text === 'string' ? text.trim() : '';

    if (!trimmed) {
      return {
        available: false,
        reason: 'EMPTY_RESPONSE',
        model,
        text: null,
      };
    }

    return {
      available: true,
      reason: null,
      model,
      text: trimmed,
    };
  } catch (err) {
    return {
      available: false,
      reason: err?.code === 'TIMEOUT' ? 'TIMEOUT' : 'API_ERROR',
      model,
      text: null,
    };
  }
}
