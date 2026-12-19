import { Type } from '@google/genai';
import { tavilySearch } from '../tavily/client.js';

// Déclaration de l'outil exposé à Gemini (function calling) et son exécution
// réelle — c'est le seul point de contact entre gemini/ et tavily/.
export const webSearchTool = {
  functionDeclarations: [
    {
      name: 'web_search',
      description:
        "Recherche sur le web (Tavily). Les résultats sont classés par pertinence, pas par date : pour tout ce qui est récent (actualité, dernière version, événement en cours), utilise `recent` et/ou `news`, sinon tu obtiens surtout de vieilles pages de référence. Chaque résultat a un titre, une URL, un extrait et `published_date` (peut être null ou approximative).",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'La requête de recherche' },
          recent: {
            type: Type.STRING,
            enum: ['day', 'week', 'month', 'year'],
            description: 'Ne garder que les pages publiées pendant cette période (jour, semaine, mois ou année écoulés)',
          },
          news: {
            type: Type.BOOLEAN,
            description: "true pour chercher dans l'actualité (presse, événements en cours)",
          },
        },
        required: ['query'],
      },
    },
  ],
};

// `args` : les arguments de l'appel de fonction ({ query, recent?, news? }).
export async function executeWebSearch({ query, recent, news } = {}) {
  return tavilySearch(query, { timeRange: recent, news: news === true });
}
