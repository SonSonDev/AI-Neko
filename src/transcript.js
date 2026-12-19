import { replyTargetName, resolveMentionsInText } from './mentions.js';
import { dayKey, formatClock } from './time.js';

const DEFAULT_MAX_CHARS = 400_000;

// Turns Discord messages (oldest first) into a plain-text transcript for the summary:
//   --- 2026-12-19 ---
//   [14:32] Alice: salut <- one line per message, in the given time zone
//   [14:33] Bob (en réponse à Alice): coucou [pièces jointes : photo.png]
// System messages and messages with neither text nor attachment are left out. When the text would
// exceed `maxChars`, the OLDEST lines are dropped (the recent end of a conversation matters most) and
// `droppedCount` says how many. Returns `{ text, lineCount, droppedCount, firstAt, lastAt }` with
// timestamps in epoch ms (null when there is nothing).
export function buildTranscript(messages, participants, { timeZone, maxChars = DEFAULT_MAX_CHARS }) {
  const { names } = participants;
  const lines = [];

  for (const msg of messages) {
    if (msg.system) continue;

    const body = resolveMentionsInText(msg.content ?? '', msg, names).trim();
    const files = [...(msg.attachments?.values?.() ?? [])].map((a) => a.name ?? 'fichier');
    const attachments = files.length > 0 ? `[pièces jointes : ${files.join(', ')}]` : '';
    const content = [body, attachments].filter(Boolean).join(' ');
    if (!content) continue;

    const author = names.get(msg.author.id) ?? msg.member?.displayName ?? msg.author.globalName ?? msg.author.username;
    const replyTo = replyTargetName(msg, names);
    const who = replyTo ? `${author} (en réponse à ${replyTo})` : author;
    const at = msg.createdTimestamp;
    lines.push({ at, day: dayKey(at, timeZone), text: `[${formatClock(at, timeZone)}] ${who}: ${content}` });
  }

  let total = lines.reduce((sum, line) => sum + line.text.length + 1, 0);
  let droppedCount = 0;
  while (total > maxChars && lines.length > 1) {
    total -= lines.shift().text.length + 1;
    droppedCount++;
  }

  const out = [];
  let currentDay;
  for (const line of lines) {
    if (line.day !== currentDay) {
      currentDay = line.day;
      out.push(`--- ${currentDay} ---`);
    }
    out.push(line.text);
  }

  return {
    text: out.join('\n'),
    lineCount: lines.length,
    droppedCount,
    firstAt: lines[0]?.at ?? null,
    lastAt: lines.at(-1)?.at ?? null,
  };
}
