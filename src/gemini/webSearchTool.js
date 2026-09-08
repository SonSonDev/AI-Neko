import { Type } from '@google/genai';
import { tavilySearch } from '../tavily/client.js';

// Déclaration de l'outil exposé à Gemini (function calling) et son exécution
// réelle — c'est le seul point de contact entre gemini/ et tavily/.
export const webSearchTool = {
  functionDeclarations: [
    {
      name: 'web_search',
      description: 'Recherche des informations récentes ou vérifiables sur le web (Tavily).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'La requête de recherche' },
        },
        required: ['query'],
      },
    },
  ],
};

export async function executeWebSearch(query) {
  return tavilySearch(query);
}
