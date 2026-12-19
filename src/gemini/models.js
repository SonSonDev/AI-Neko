import { GoogleGenAI } from '@google/genai';
import { messages } from '../strings.js';

// Modèle principal + modèles de secours essayés dans l'ordre si le précédent
// échoue. Personnalisable via GEMINI_MODEL (principal) et GEMINI_FALLBACK_MODELS
// (liste séparée par des virgules).
const DEFAULT_PRIMARY_MODEL = 'gemini-3.6-flash';
// Checked 2026-12-19 on Google's pricing and deprecation pages: three distinct models with a free tier.
// gemini-3.5-flash only redirects to gemini-3.6-flash, gemini-2.5-flash is shut down (redirects to
// gemini-3.5-flash-lite) and gemini-2.0-flash is shut down, so none of them is a real fallback.
// gemini-3.1-flash-lite is announced to stop on 2027-05-07 at the earliest: replace it before then.
const DEFAULT_FALLBACK_MODELS = 'gemini-3.5-flash-lite,gemini-3.1-flash-lite';

// Main model first, then the fallbacks in order, without repeating the main one.
export function buildModelChain(primary, fallbackList) {
  const fallbacks = fallbackList
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return [primary, ...fallbacks.filter((m) => m !== primary)];
}

// 429 = quota atteint, 503 = modèle temporairement surchargé, 404 = modèle
// inexistant/retiré (ex: un ID de la chaîne qui n'est plus disponible) —
// dans les trois cas, ça vaut le coup d'essayer le modèle suivant plutôt que
// de faire échouer toute la requête.
export function isRetryableError(err) {
  return err?.status === 429 || err?.status === 503 || err?.status === 404;
}

// Builds `generate(contents, config)`: calls `generateContent({ model, contents, config })` for each
// model of the chain until one answers; an error that is not retryable aborts at once, and when every
// model fails the last error is thrown. `generateContent` and `log` are parameters so tests can fake the SDK.
export function createGenerator(generateContent, modelChain, log = console.log) {
  return async function generate(contents, config) {
    let lastErr;
    for (const model of modelChain) {
      const startedAt = Date.now();
      try {
        const result = await generateContent({ model, contents, config });
        log(messages.gemini.modelAnswered(model, Date.now() - startedAt));
        return result;
      } catch (err) {
        if (!isRetryableError(err)) throw err;
        console.warn(`Modèle ${model} indisponible (${err.status}) après ${Date.now() - startedAt} ms, passage au modèle suivant...`);
        lastErr = err;
      }
    }
    throw lastErr;
  };
}

// The SDK client is created on first use: importing this module never needs the API key.
let ai;

export const generate = createGenerator(
  (params) => {
    ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    return ai.models.generateContent(params);
  },
  buildModelChain(
    process.env.GEMINI_MODEL ?? DEFAULT_PRIMARY_MODEL,
    process.env.GEMINI_FALLBACK_MODELS ?? DEFAULT_FALLBACK_MODELS,
  ),
);
