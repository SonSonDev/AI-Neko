import { GoogleGenAI } from '@google/genai';
import { systemInstruction } from './persona.js';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.6-flash';

function extractSources(response) {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set();
  const sources = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({ title: chunk.web.title || uri, uri });
  }

  return sources;
}

export async function askGemini(contents) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
  });

  const text = response.text ?? '';
  const sources = extractSources(response);
  if (sources.length === 0) return text;

  const sourcesList = sources.map((s) => `- [${s.title}](${s.uri})`).join('\n');
  return `${text}\n\n**Sources :**\n${sourcesList}`;
}
