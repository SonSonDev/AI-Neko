import { GoogleGenAI } from '@google/genai';
import { systemInstruction } from './persona.js';
import { webSearchTool, executeWebSearch } from './webSearchTool.js';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.6-flash';
const MAX_TOOL_ROUNDS = 4;
const MAX_DISPLAYED_SOURCES = 5;

function generate(contents) {
  return ai.models.generateContent({
    model: MODEL,
    contents,
    config: { systemInstruction, tools: [webSearchTool] },
  });
}

export async function askGemini(initialContents) {
  const contents = [...initialContents];
  const sources = [];
  const seenUrls = new Set();

  let response = await generate(contents);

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

    response = await generate(contents);
  }

  const text = response.text ?? '';
  if (sources.length === 0) return text;

  const sourcesList = sources
    .slice(0, MAX_DISPLAYED_SOURCES)
    .map((s) => `- [${s.title}](${s.url})`)
    .join('\n');
  return `${text}\n\n**Sources :**\n${sourcesList}`;
}
