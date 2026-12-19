import { generate } from './models.js';
import { buildSystemInstruction } from './persona.js';
import { webSearchTool, executeWebSearch } from './webSearchTool.js';

const MAX_TOOL_ROUNDS = 4;

// Un appel Gemini avec l'outil de recherche web déclaré ; la chaîne de modèles
// de secours est dans models.js.
const generateWithSearch = (contents, systemInstruction) =>
  generate(contents, { systemInstruction, tools: [webSearchTool] });

// Renvoie `{ text, sources }` : les sources (dédupliquées par URL, `{ title, url,
// content }`) ne sont PAS ajoutées au texte, c'est à l'appelant de les présenter.
// `participantsNote` : texte libre ajouté à la consigne système (qui est dans
// le thread, sous quels noms) — voir persona.js.
export async function askGemini(initialContents, { participantsNote } = {}) {
  const contents = [...initialContents];
  const sources = [];
  const seenUrls = new Set();
  const systemInstruction = buildSystemInstruction({ participantsNote });

  let response = await generateWithSearch(contents, systemInstruction);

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

    response = await generateWithSearch(contents, systemInstruction);
  }

  return { text: response.text ?? '', sources };
}
