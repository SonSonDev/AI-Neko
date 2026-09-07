// Construit le tableau `contents` attendu par l'API Gemini à partir des
// messages d'un thread Discord : mappe auteur → rôle (user/model) et fusionne
// les messages consécutifs de même rôle (ex: deux personnes qui écrivent
// avant que le bot ait répondu), car Gemini attend une alternance stricte.
export function buildGeminiContents(discordMessages, botUserId) {
  const contents = [];

  for (const msg of discordMessages) {
    if (msg.system) continue;
    const text = msg.content.trim();
    if (!text) continue;

    const role = msg.author.id === botUserId ? 'model' : 'user';
    const text2 = role === 'user' ? `${msg.member?.displayName ?? msg.author.username}: ${text}` : text;

    const last = contents[contents.length - 1];
    if (last?.role === role) {
      last.parts[0].text += `\n${text2}`;
    } else {
      contents.push({ role, parts: [{ text: text2 }] });
    }
  }

  return contents;
}
