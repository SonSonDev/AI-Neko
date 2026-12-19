import { generateSummary } from './models.js';

// Neutral on purpose: a summary is read by the whole channel, so no persona and no web search.
export const summaryInstruction = `Tu résumes une conversation Discord. Tu réponds en français.

Entrée : un en-tête (salon, période, nombre de messages) puis la conversation, une ligne par message : "[HH:MM] Nom: message". Une ligne "--- date ---" marque un changement de jour. "(en réponse à X)" indique à qui un message répond ; les mentions apparaissent sous la forme @Nom.

Consignes :
- Rédige une synthèse fidèle : n'invente rien, n'ajoute aucun avis. Ignore le bavardage sans intérêt.
- Structure (omets une partie quand il n'y a rien à dire) : une ou deux phrases de vue d'ensemble, puis **Sujets abordés** en puces, **Décisions** en puces, **Questions ouvertes / à faire** en puces.
- Attribue une idée, une décision ou une tâche à la personne concernée quand c'est utile, en écrivant son nom SANS "@".
- Reste concis : en général moins de 1500 caractères, plus seulement si la conversation est dense. Ne cite pas chaque message.
- Format : markdown Discord (**gras**, puces "-"), jamais de titres markdown (#).`;

// `meta` : { channelName, from, to, count } — texte déjà formaté pour l'en-tête.
export function buildSummaryContents(transcript, { channelName, from, to, count }) {
  const header = `Salon : ${channelName}\nPériode : du ${from} au ${to}\nMessages : ${count}`;
  return [{ role: 'user', parts: [{ text: `${header}\n\n${transcript}` }] }];
}

export async function summarizeTranscript(transcript, meta) {
  const response = await generateSummary(buildSummaryContents(transcript, meta), {
    systemInstruction: summaryInstruction,
  });
  return response.text ?? '';
}
