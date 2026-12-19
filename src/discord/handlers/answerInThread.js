import { askGemini } from '../../gemini/client.js';
import { buildReplyPayload } from '../replies.js';
import { messages } from '../../strings.js';
import { buildAllowedMentions, describeParticipants, linkMentions } from '../../mentions.js';

// Poste un placeholder dans le thread, demande le contenu à envoyer à Gemini
// (buildContents reçoit le placeholder, utile pour l'exclure de l'historique, et
// renvoie `{ contents, participants }`), puis remplace le placeholder par la
// réponse. Toute erreur (construction du contenu ou appel Gemini) est reportée
// directement dans le thread, jamais seulement en réponse éphémère à
// l'utilisateur qui a lancé la commande.
//
// Les "@Nom" écrits par le modèle deviennent de vraies mentions, limitées aux
// participants. Une mention ajoutée en ÉDITANT un message n'envoie, à notre
// connaissance, aucune notification : si la réponse mentionne quelqu'un, elle
// est donc envoyée comme nouveau message et le placeholder est supprimé.
export async function answerInThread(thread, buildContents) {
  let placeholder;
  try {
    placeholder = await thread.send(messages.gemini.thinking);
    const { contents, participants } = await buildContents(placeholder);
    const { text: geminiText, sources } = await askGemini(contents, {
      participantsNote: describeParticipants(participants),
    });
    const answer = geminiText || messages.gemini.noAnswer;

    const { text, mentionedIds } = linkMentions(answer, participants);
    // The attached full text keeps readable "@Name" instead of raw <@id>.
    const payload = {
      ...buildReplyPayload(text, { fullText: answer, sources }),
      allowedMentions: buildAllowedMentions(mentionedIds),
    };

    if (mentionedIds.length === 0) {
      await placeholder.edit(payload);
    } else {
      await thread.send(payload);
      await placeholder.delete().catch((err) => console.error(messages.gemini.placeholderDeleteFailed, err));
    }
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
