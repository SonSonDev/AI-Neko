import { isTrackedThread } from '../threadStore.js';
import { runExclusive } from '../../threadQueue.js';
import { fetchAllThreadMessages } from '../replies.js';
import { loadMemberNames } from '../participants.js';
import { buildGeminiContents } from '../../discordToGemini.js';
import { buildParticipants, collectUserIds } from '../../mentions.js';
import { answerInThread } from './answerInThread.js';

export function attachMessageHandler(client) {
  client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.channel.isThread()) return;
    if (!(await isTrackedThread(message.channel.id))) return;

    const thread = message.channel;

    await runExclusive(thread.id, () =>
      answerInThread(thread, async (placeholder) => {
        const history = await fetchAllThreadMessages(thread, { excludeId: placeholder.id });
        const memberNames = await loadMemberNames(thread.guild, collectUserIds(history));
        const participants = buildParticipants(history, { botUserId: client.user.id, memberNames });
        return {
          contents: buildGeminiContents(history, client.user.id, participants),
          participants,
        };
      }),
    );
  });
}
