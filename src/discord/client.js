import { Client, GatewayIntentBits, Partials } from 'discord.js';

export function createDiscordClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Channel],
    // Safe default for every message the bot sends: nothing pings anyone (no @everyone, @here, role or
    // user) unless a handler explicitly allows specific users for that message.
    allowedMentions: { parse: [], repliedUser: false },
  });
}
