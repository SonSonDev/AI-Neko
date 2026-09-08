import { commands } from '../commands.js';
import { messages } from '../../strings.js';

export function attachCommandRegistration(client) {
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
}
