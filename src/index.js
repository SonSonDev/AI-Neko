import 'dotenv/config';
import { Client, GatewayIntentBits, Partials, ChannelType, MessageFlags } from 'discord.js';
import { askGemini } from './gemini.js';
import { addThread, isTrackedThread } from './threadStore.js';
import { commands } from './commands.js';
import { commandCopy, messages } from './strings.js';
import { buildGeminiContents } from './geminiFormat.js';
import { fetchAllThreadMessages, buildReplyPayload } from './discordHelpers.js';
import { runExclusive } from './threadQueue.js';

for (const key of ['DISCORD_BOT_TOKEN', 'GEMINI_API_KEY']) {
  if (!process.env[key]) {
    console.error(messages.bot.missingEnvVar(key));
    process.exit(1);
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once('clientReady', async () => {
  console.log(messages.bot.connected(client.user.tag));

  const results = await Promise.allSettled(
    client.guilds.cache.map((guild) => guild.commands.set(commands)),
  );
  const failures = results.filter((r) => r.status === 'rejected');
  console.log(messages.bot.commandsRegistered(results.length - failures.length, results.length));
  for (const failure of failures) {
    console.error(messages.bot.commandsRegisterFailedOnGuild, failure.reason);
  }
});

client.on('guildCreate', async (guild) => {
  try {
    await guild.commands.set(commands);
    console.log(messages.bot.commandsRegisteredOnNewGuild(guild.name));
  } catch (err) {
    console.error(messages.bot.commandsRegisterFailedOnNamedGuild(guild.name), err);
  }
});

// Poste un placeholder dans le thread, demande le contenu à envoyer à Gemini
// (buildContents reçoit le placeholder, utile pour l'exclure de l'historique),
// puis édite le placeholder avec la réponse. Toute erreur (construction du
// contenu ou appel Gemini) est reportée directement dans le thread, jamais
// seulement en réponse éphémère à l'utilisateur qui a lancé la commande.
async function answerInThread(thread, buildContents) {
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

    const thread = await interaction.channel.threads.create({
      name: prompt.slice(0, 90),
      type: ChannelType.PublicThread,
      reason: messages.aineko.threadReason(interaction.user.tag),
    });

    await addThread(thread.id);
    await interaction.editReply(messages.aineko.threadStarted(thread));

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

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.channel.isThread()) return;
  if (!(await isTrackedThread(message.channel.id))) return;

  const thread = message.channel;

  await runExclusive(thread.id, () =>
    answerInThread(thread, async (placeholder) => {
      const history = await fetchAllThreadMessages(thread, { excludeId: placeholder.id });
      return buildGeminiContents(history, client.user.id);
    }),
  );
});

client.on('error', (err) => {
  console.error(messages.bot.clientError, err);
});

process.on('unhandledRejection', (err) => {
  console.error(messages.bot.unhandledRejection, err);
});

async function shutdown(signal) {
  console.log(messages.bot.shuttingDown(signal));
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(process.env.DISCORD_BOT_TOKEN);
