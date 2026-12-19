import { MessageFlags } from 'discord.js';
import { commandCopy, messages } from '../../strings.js';
import { buildParticipants, collectUserIds } from '../../mentions.js';
import { formatDateTime, getTimeZone, parseSince } from '../../time.js';
import { buildTranscript } from '../../transcript.js';
import { DEFAULT_SUMMARY_MODE, summarizeTranscript } from '../../gemini/summarize.js';
import { fetchMessagesSince } from '../fetchSince.js';
import { addThread } from '../threadStore.js';
import { loadMemberNames } from '../participants.js';
import { buildReplyPayload } from '../replies.js';

// Discord API error codes: 50001 Missing Access, 50013 Missing Permissions.
const ACCESS_ERROR_CODES = new Set([50001, 50013]);

// /synthese since:<time> — summarises what was said in the current channel or thread since a time.
// The answer is public, in the message when it fits, otherwise cut with synthese.md attached.
export function attachSyntheseCommand(client) {
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== commandCopy.synthese.name) return;

    try {
      const { channel } = interaction;
      if (typeof channel?.messages?.fetch !== 'function') {
        await interaction.reply({ content: messages.synthese.wrongChannelType, flags: MessageFlags.Ephemeral });
        return;
      }

      const timeZone = getTimeZone();
      const parsed = parseSince(interaction.options.getString(commandCopy.synthese.sinceOption.name, true), {
        timeZone,
      });
      if (!parsed.ok) {
        await interaction.reply({
          content: parsed.reason === 'future' ? messages.synthese.futureTime : messages.synthese.invalidTime,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const mode = interaction.options.getString(commandCopy.synthese.modeOption.name) ?? DEFAULT_SUMMARY_MODE;

      await interaction.deferReply();

      let mark = Date.now();
      const step = (name, detail) => {
        const now = Date.now();
        console.log(messages.synthese.timing(name, now - mark, detail));
        mark = now;
      };

      const { messages: history, truncated } = await fetchMessagesSince(channel, parsed.date);
      step('lecture des messages', `${history.length} message(s)${truncated ? ', tronqué' : ''}`);
      const memberNames = await loadMemberNames(interaction.guild, collectUserIds(history));
      step('recherche des pseudos', `${memberNames.size} pseudo(s)`);
      const participants = buildParticipants(history, { botUserId: client.user.id, memberNames });
      const transcript = buildTranscript(history, participants, { timeZone });

      if (transcript.lineCount === 0) {
        await interaction.editReply(messages.synthese.noMessages(formatDateTime(parsed.date.getTime(), timeZone)));
        return;
      }

      const from = formatDateTime(transcript.firstAt, timeZone);
      const to = formatDateTime(transcript.lastAt, timeZone);
      const summary = await summarizeTranscript(
        transcript.text,
        { channelName: channel.name, from, to, count: transcript.lineCount },
        { mode },
      );

      step('appel Gemini', `${summary.length} caractères, mode ${mode}`);

      const incomplete = truncated || transcript.droppedCount > 0;
      const header = [
        messages.synthese.header(transcript.lineCount, from, to),
        incomplete ? messages.synthese.incomplete(from) : null,
      ]
        .filter(Boolean)
        .join('\n');

      const reply = await interaction.editReply(
        buildReplyPayload(`${header}\n\n${summary || messages.gemini.noAnswer}`, { fileName: 'synthese.md' }),
      );
      step('envoi de la réponse');

      // A thread under the summary, tracked like an /aineko thread, so people can ask follow-up questions.
      // Threads cannot be created inside a thread, and a failure here must not lose the summary.
      if (!channel.isThread()) {
        try {
          const thread = await reply.startThread({
            name: messages.synthese.threadName(from, to).slice(0, 100),
            reason: messages.synthese.threadReason(interaction.user.tag),
          });
          await addThread(thread.id);
        } catch (threadErr) {
          console.error(messages.synthese.threadFailed, threadErr);
        }
      }
    } catch (err) {
      console.error(messages.synthese.commandError, err);
      const content = ACCESS_ERROR_CODES.has(err?.code) ? messages.synthese.noAccess : messages.gemini.genericError;
      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(content);
        } else {
          await interaction.reply({ content, flags: MessageFlags.Ephemeral });
        }
      } catch (replyErr) {
        console.error(messages.bot.notifyFailedAfterError, replyErr);
      }
    }
  });
}
