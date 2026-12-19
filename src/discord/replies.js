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
// mentions <@id>. `sources` (liste `{ title, url, content }`) n'apparaît jamais
// dans le message : elle part dans un fichier `sources.md` à part. `fileName` nomme le fichier du texte complet.
export function buildReplyPayload(text, { fullText = text, sources = [], fileName = 'reponse.md' } = {}) {
  const files = [];
  let content = text;

  if (text.length > DISCORD_MESSAGE_LIMIT) {
    const notice = `${copy.gemini.longAnswerNotice}\n\n`;
    const available = DISCORD_MESSAGE_LIMIT - notice.length - TRUNCATION_SUFFIX.length;
    content = notice + text.slice(0, available) + TRUNCATION_SUFFIX;
    files.push(new AttachmentBuilder(Buffer.from(fullText, 'utf8'), { name: fileName }));
  }

  if (sources.length > 0) {
    files.push(new AttachmentBuilder(Buffer.from(buildSourcesMarkdown(sources), 'utf8'), { name: 'sources.md' }));
  }

  return { content, files };
}

const SOURCE_SNIPPET_LIMIT = 300;

// Tavily gives an estimated date like "Tue, 11 Mar 2025 17:00:00 GMT" (or null): shown as YYYY-MM-DD when it
// parses, as received otherwise, and not at all when absent.
function formatPublishedDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

// Contenu du fichier sources.md : une entrée numérotée par source, avec un
// extrait de la page en citation quand il y en a un.
export function buildSourcesMarkdown(sources) {
  const items = sources.map((source, index) => {
    const title = (source.title || source.url).replace(/[[\]]/g, '');
    const snippet = (source.content ?? '').replace(/\s+/g, ' ').trim();
    const quote = snippet
      ? `\n   > ${snippet.length > SOURCE_SNIPPET_LIMIT ? `${snippet.slice(0, SOURCE_SNIPPET_LIMIT - 1)}…` : snippet}`
      : '';
    const date = formatPublishedDate(source.published_date);
    return `${index + 1}. [${title}](${source.url})${date ? ` — ${date}` : ''}${quote}`;
  });
  return `# Sources\n\n${items.join('\n\n')}\n`;
}
