import { AttachmentBuilder } from 'discord.js';
import { messages as copy } from '../strings.js';

const DISCORD_MESSAGE_LIMIT = 2000;
const TRUNCATION_SUFFIX = '…';

// Récupère tous les messages d'un thread (l'API Discord pagine par 100),
// dans l'ordre chronologique (du plus ancien au plus récent).
export async function fetchAllThreadMessages(channel, { excludeId } = {}) {
  const batches = [];
  let before;

  for (;;) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (batch.size === 0) break;
    batches.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }

  batches.reverse();
  return excludeId ? batches.filter((msg) => msg.id !== excludeId) : batches;
}

// Prépare le contenu à envoyer/éditer sur Discord : tronque à la limite de
// 2000 caractères et joint le texte complet en pièce jointe si nécessaire.
// `fullText` (défaut : `text`) est le contenu du fichier joint : il permet de
// garder des "@Nom" lisibles dans le fichier alors que le message contient des
// mentions <@id>.
export function buildReplyPayload(text, { fullText = text } = {}) {
  if (text.length <= DISCORD_MESSAGE_LIMIT) {
    return { content: text, files: [] };
  }

  const notice = `${copy.gemini.longAnswerNotice}\n\n`;
  const available = DISCORD_MESSAGE_LIMIT - notice.length - TRUNCATION_SUFFIX.length;
  const truncated = notice + text.slice(0, available) + TRUNCATION_SUFFIX;
  const file = new AttachmentBuilder(Buffer.from(fullText, 'utf8'), { name: 'reponse.txt' });

  return { content: truncated, files: [file] };
}
