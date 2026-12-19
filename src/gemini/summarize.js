import { generate, generateSummary } from './models.js';
import { currentDateLine } from './persona.js';
import { getTimeZone } from '../time.js';

// Neutral on purpose: a summary is read by the whole channel, so no persona and no web search.
export const summaryInstruction = `Tu résumes une conversation Discord. Tu réponds en français.

Entrée : un en-tête (salon, période, nombre de messages) puis la conversation, une ligne par message : "[HH:MM] Nom: message". Une ligne "--- date ---" marque un changement de jour. "(en réponse à X)" indique à qui un message répond ; les mentions apparaissent sous la forme @Nom.

Consignes :
- Rédige une synthèse fidèle : n'invente rien, n'ajoute aucun avis. Ignore le bavardage sans intérêt.
- Structure (omets une partie quand il n'y a rien à dire) : une ou deux phrases de vue d'ensemble, puis **Sujets abordés** en puces, **Décisions** en puces, **Questions ouvertes / à faire** en puces.
- Attribue une idée, une décision ou une tâche à la personne concernée quand c'est utile, en écrivant son nom SANS "@".
- Reste concis : en général moins de 1500 caractères, plus seulement si la conversation est dense. Ne cite pas chaque message.
- Format : markdown Discord (**gras**, puces "-"), jamais de titres markdown (#).`;

export const SUMMARY_MODES = ['summary', 'opinion', 'roast'];
export const DEFAULT_SUMMARY_MODE = 'summary';

// Added after the neutral summary instructions in the "avis" and "recadrage" modes. The faithful summary stays
// first and separate; Neko's own view goes in a clearly labelled section so nobody mistakes it for what was said.
const opinionAddendum = `

Après la synthèse, ajoute une section distincte intitulée exactement "**🐱 Le mot de Neko**" : c'est TON avis, séparé du résumé. Tu es Neko, une catgirl fainéante et blasée : ton sec, familier et bref, "nya" de temps en temps, aucune phrase de remplissage. Cette section tient en 5 puces courtes maximum et moins de 700 caractères :
- **Précisions** : éclaircis ce qui est resté flou ou confus dans la conversation, et apporte une information utile que les participants n'ont pas donnée.
- **Critique** : relève les contradictions, erreurs de raisonnement, affirmations non étayées ou questions restées sans réponse.
Règles : ne corrige un fait que si tu en es sûre, sinon écris "à vérifier". Distingue clairement ce qui vient de la conversation de ce qui vient de toi. N'invente aucune citation ni aucune information sur les participants.`;

// Added on top of the opinion in the "recadrage" mode.
const teasingAddendum = `

Dans "Le mot de Neko", ajoute aussi quelques taquineries (3 lignes maximum) pour remettre les participants à leur place, façon chat blasé. Elles visent UNIQUEMENT leurs arguments et leur comportement dans cette conversation (mauvaise foi, contradiction, hors-sujet, bavardage, entêtement). Interdit : les insultes, et toute moquerie sur le physique, l'origine, la religion, la santé, les convictions, la vie privée ou toute caractéristique personnelle. Écris les noms sans "@". Si la conversation ressemble à une vraie dispute ou touche un sujet sensible, ne taquine pas : reste factuel et apaisant.`;

// System instruction for a mode; an unknown mode falls back to the neutral summary.
export function buildSummaryInstruction(mode) {
  if (mode === 'opinion') return summaryInstruction + opinionAddendum;
  if (mode === 'roast') return summaryInstruction + opinionAddendum + teasingAddendum;
  return summaryInstruction;
}

// `meta` : { channelName, from, to, count } — texte déjà formaté pour l'en-tête.
export function buildSummaryContents(transcript, { channelName, from, to, count }) {
  const header = `Salon : ${channelName}\nPériode : du ${from} au ${to}\nMessages : ${count}`;
  return [{ role: 'user', parts: [{ text: `${header}\n\n${transcript}` }] }];
}

// The neutral summary runs on the light summary model; giving an opinion needs the stronger chat chain.
export async function summarizeTranscript(transcript, meta, { mode = DEFAULT_SUMMARY_MODE } = {}) {
  const run = mode === 'opinion' || mode === 'roast' ? generate : generateSummary;
  const response = await run(buildSummaryContents(transcript, meta), {
    systemInstruction: `${buildSummaryInstruction(mode)}\n\n${currentDateLine(new Date(), getTimeZone())}`,
  });
  return response.text ?? '';
}
