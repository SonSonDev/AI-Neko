import { GoogleGenAI } from '@google/genai';
import { withParticipants } from './persona.js';
import { webSearchTool, executeWebSearch } from './webSearchTool.js';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MAX_TOOL_ROUNDS = 4;
const MAX_DISPLAYED_SOURCES = 5;

// Modèle principal + modèles de secours essayés dans l'ordre si le
// précédent échoue. Personnalisable via GEMINI_MODEL (principal) et
// GEMINI_FALLBACK_MODELS (liste séparée par des virgules).
const PRIMARY_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.6-flash';
const FALLBACK_MODELS = (
  process.env.GEMINI_FALLBACK_MODELS ??
  'gemini-3.5-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.0-flash'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const MODEL_CHAIN = [PRIMARY_MODEL, ...FALLBACK_MODELS.filter((m) => m !== PRIMARY_MODEL)];

// 429 = quota atteint, 503 = modèle temporairement surchargé, 404 = modèle
// inexistant/retiré (ex: un ID de la chaîne qui n'est plus disponible) —
// dans les trois cas, ça vaut le coup d'essayer le modèle suivant plutôt que
// de faire échouer toute la requête.
function isRetryableError(err) {
  return err?.status === 429 || err?.status === 503 || err?.status === 404;
}

async function generate(contents, systemInstruction) {
  let lastErr;
  for (const model of MODEL_CHAIN) {
    try {
      return await ai.models.generateContent({
        model,
        contents,
        config: { systemInstruction, tools: [webSearchTool] },
      });
    } catch (err) {
      if (!isRetryableError(err)) throw err;
      console.warn(`Modèle ${model} indisponible (${err.status}), passage au modèle suivant...`);
      lastErr = err;
    }
  }
  throw lastErr;
}

// `participantsNote` : texte libre ajouté à la consigne système (qui est dans
// le thread, sous quels noms) — voir persona.js.
export async function askGemini(initialContents, { participantsNote } = {}) {
  const contents = [...initialContents];
  const sources = [];
  const seenUrls = new Set();
  const systemInstruction = withParticipants(participantsNote);

  let response = await generate(contents, systemInstruction);

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const functionCalls = response.functionCalls;
    if (!functionCalls || functionCalls.length === 0) break;

    // On repousse le tour du modèle tel quel (et non reconstruit à la main)
    // pour conserver le thought_signature requis par l'API entre deux appels
    // de fonction.
    contents.push(response.candidates[0].content);

    const functionResponses = [];
    for (const call of functionCalls) {
      let results = [];
      try {
        results = await executeWebSearch(call.args.query);
        for (const r of results) {
          if (!seenUrls.has(r.url)) {
            seenUrls.add(r.url);
            sources.push(r);
          }
        }
      } catch (err) {
        console.error('Erreur recherche web:', err);
      }
      functionResponses.push({
        functionResponse: { name: call.name, response: { results } },
      });
    }
    contents.push({ role: 'user', parts: functionResponses });

    response = await generate(contents, systemInstruction);
  }

  const text = response.text ?? '';
  if (sources.length === 0) return text;

  const sourcesList = sources
    .slice(0, MAX_DISPLAYED_SOURCES)
    .map((s) => `- [${s.title}](${s.url})`)
    .join('\n');
  return `${text}\n\n**Sources :**\n${sourcesList}`;
}
