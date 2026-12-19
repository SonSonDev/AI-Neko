import { messages } from './strings.js';
import { replyTargetName, resolveMentionsInText } from './mentions.js';

// Début du message que /aineko poste avant d'ouvrir son thread ("**Prompt :** …").
const PROMPT_PREFIX = messages.aineko.promptPosted('');
// Texte (pour le modèle) qui tient lieu de demande quand un thread démarre sous une synthèse.
const SUMMARY_REQUEST_NOTE = 'a demandé une synthèse de la conversation du salon';

// Ajoute un tour, en le fusionnant avec le précédent s'il a le même rôle :
// Gemini attend une alternance stricte user/model.
function pushTurn(contents, role, text) {
  const last = contents[contents.length - 1];
  if (last?.role === role) {
    last.parts[0].text += `\n${text}`;
  } else {
    contents.push({ role, parts: [{ text }] });
  }
}

// Un thread démarré sous un message du bot (le prompt de /aineko, la synthèse de
// /synthese) ne contient PAS ce message : Discord n'y met qu'un message système
// vide, que buildGeminiContents ignore. On le récupère à part
// (thread.fetchStarterMessage()) et on le transforme en premiers tours :
//  - "**Prompt :** question"  -> tour user "Nom: question" (Nom = qui a lancé la commande) ;
//  - une synthèse             -> tour user "Nom: (a demandé une synthèse…)" puis tour model = la synthèse.
// Renvoie une liste de `{ role, text }`.
export function buildStarterTurns(starter, botUserId, names = new Map()) {
  if (!starter) return [];
  const content = resolveMentionsInText(starter.content ?? '', starter, names).trim();
  if (!content) return [];

  const asker = starter.interactionMetadata?.user;
  const askerName = asker ? (names.get(asker.id) ?? asker.globalName ?? asker.username) : null;

  if (content.startsWith(PROMPT_PREFIX)) {
    const prompt = content.slice(PROMPT_PREFIX.length);
    return [{ role: 'user', text: askerName ? `${askerName}: ${prompt}` : prompt }];
  }

  const turns = [];
  if (askerName) turns.push({ role: 'user', text: `${askerName}: (${SUMMARY_REQUEST_NOTE})` });
  turns.push({ role: starter.author?.id === botUserId || askerName ? 'model' : 'user', text: content });
  return turns;
}

// Construit le tableau `contents` attendu par l'API Gemini à partir des
// messages d'un thread Discord : mappe auteur → rôle (user/model) et fusionne
// les messages consécutifs de même rôle (ex: deux personnes qui écrivent
// avant que le bot ait répondu), car Gemini attend une alternance stricte.
//
// `participants` (voir mentions.js) donne le nom à afficher de chaque auteur ;
// les mentions <@id> du texte sont remplacées par @Nom pour que le modèle
// puisse faire le lien entre une mention et une personne.
// `starter` : le message qui a démarré le thread (voir buildStarterTurns).
export function buildGeminiContents(discordMessages, botUserId, participants = { names: new Map() }, { starter } = {}) {
  const { names } = participants;
  const contents = [];

  for (const turn of buildStarterTurns(starter, botUserId, names)) pushTurn(contents, turn.role, turn.text);

  for (const msg of discordMessages) {
    if (msg.system) continue;
    const text = resolveMentionsInText(msg.content, msg, names).trim();
    if (!text) continue;

    const role = msg.author.id === botUserId ? 'model' : 'user';
    let text2 = text;
    if (role === 'user') {
      const author =
        names.get(msg.author.id) ?? msg.member?.displayName ?? msg.author.globalName ?? msg.author.username;
      const replyTo = replyTargetName(msg, names);
      text2 = `${replyTo ? `${author} (en réponse à ${replyTo})` : author}: ${text}`;
    }
    pushTurn(contents, role, text2);
  }

  return contents;
}
