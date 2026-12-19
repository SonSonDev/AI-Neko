import { replyTargetName, resolveMentionsInText } from './mentions.js';

// Construit le tableau `contents` attendu par l'API Gemini à partir des
// messages d'un thread Discord : mappe auteur → rôle (user/model) et fusionne
// les messages consécutifs de même rôle (ex: deux personnes qui écrivent
// avant que le bot ait répondu), car Gemini attend une alternance stricte.
//
// `participants` (voir mentions.js) donne le nom à afficher de chaque auteur ;
// les mentions <@id> du texte sont remplacées par @Nom pour que le modèle
// puisse faire le lien entre une mention et une personne.
export function buildGeminiContents(discordMessages, botUserId, participants = { names: new Map() }) {
  const { names } = participants;
  const contents = [];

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

    const last = contents[contents.length - 1];
    if (last?.role === role) {
      last.parts[0].text += `\n${text2}`;
    } else {
      contents.push({ role, parts: [{ text: text2 }] });
    }
  }

  return contents;
}
