import { MessageFlags } from 'discord.js';
import { commandCopy, messages } from '../../strings.js';
import { addThread } from '../threadStore.js';
import { runExclusive } from '../../threadQueue.js';
import { answerInThread } from './answerInThread.js';

export function attachAinekoCommand(client) {
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== commandCopy.aineko.name) return;

    try {
      if (typeof interaction.channel?.threads?.create !== 'function') {
        await interaction.reply({
          content: messages.aineko.wrongChannelType,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const prompt = interaction.options.getString(commandCopy.aineko.promptOption.name, true);
      await interaction.deferReply();

      const replyMessage = await interaction.editReply(messages.aineko.promptPosted(prompt));

      // Thread créé à partir du message de réponse (plutôt qu'un thread
      // "flottant" du salon) : Discord l'affiche en aperçu sous le message
      // au lieu de poster un message système séparé "X a commencé un fil".
      const thread = await replyMessage.startThread({
        name: prompt.slice(0, 90),
        reason: messages.aineko.threadReason(interaction.user.tag),
      });

      await addThread(thread.id);

      await runExclusive(thread.id, () =>
        answerInThread(thread, () => [{ role: 'user', parts: [{ text: prompt }] }]),
      );
    } catch (err) {
      console.error(messages.aineko.commandError, err);
      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(messages.gemini.genericError);
        } else {
          await interaction.reply({ content: messages.gemini.genericError, flags: MessageFlags.Ephemeral });
        }
      } catch (replyErr) {
        console.error(messages.bot.notifyFailedAfterError, replyErr);
      }
    }
  });
}
