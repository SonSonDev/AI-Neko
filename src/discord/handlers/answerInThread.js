import { askGemini } from '../../gemini/client.js';
import { buildReplyPayload } from '../replies.js';
import { messages } from '../../strings.js';

// Poste un placeholder dans le thread, demande le contenu à envoyer à Gemini
// (buildContents reçoit le placeholder, utile pour l'exclure de l'historique),
// puis édite le placeholder avec la réponse. Toute erreur (construction du
// contenu ou appel Gemini) est reportée directement dans le thread, jamais
// seulement en réponse éphémère à l'utilisateur qui a lancé la commande.
export async function answerInThread(thread, buildContents) {
  let placeholder;
  try {
    placeholder = await thread.send(messages.gemini.thinking);
    const contents = await buildContents(placeholder);
    const answer = await askGemini(contents);
    await placeholder.edit(buildReplyPayload(answer || messages.gemini.noAnswer));
  } catch (err) {
    console.error(messages.gemini.threadHandlerError, err);
    try {
      if (placeholder) {
        await placeholder.edit(messages.gemini.threadHandlerErrorReply);
      } else {
        await thread.send(messages.gemini.threadHandlerErrorReply);
      }
    } catch (replyErr) {
      console.error(messages.bot.notifyFailedAfterError, replyErr);
    }
  }
}
