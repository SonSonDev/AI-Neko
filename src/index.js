import 'dotenv/config';
import { messages } from './strings.js';
import { createDiscordClient } from './discord/client.js';
import { attachCommandRegistration } from './discord/handlers/registerCommands.js';
import { attachAinekoCommand } from './discord/handlers/aineko.js';
import { attachSyntheseCommand } from './discord/handlers/synthese.js';
import { getTimeZone, isValidTimeZone } from './time.js';
import { attachMessageHandler } from './discord/handlers/messageCreate.js';
import { attachErrorLogging, attachProcessSignals } from './discord/handlers/lifecycle.js';

for (const key of ['DISCORD_BOT_TOKEN', 'GEMINI_API_KEY', 'TAVILY_API_KEY']) {
  if (!process.env[key]) {
    console.error(messages.bot.missingEnvVar(key));
    process.exit(1);
  }
}

if (!isValidTimeZone(getTimeZone())) {
  console.error(messages.bot.invalidTimeZone(getTimeZone()));
  process.exit(1);
}

const client = createDiscordClient();

attachCommandRegistration(client);
attachAinekoCommand(client);
attachSyntheseCommand(client);
attachMessageHandler(client);
attachErrorLogging(client);
attachProcessSignals(client);

client.login(process.env.DISCORD_BOT_TOKEN);
