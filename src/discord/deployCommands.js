import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commands } from './commands.js';
import { messages } from '../strings.js';

// Optionnel : le bot enregistre déjà ses commandes par serveur au démarrage
// (voir src/index.js). Ce script sert uniquement à un déploiement global
// (visible sur tous les serveurs, y compris ceux où le bot n'est pas encore
// connecté), ce qui peut prendre jusqu'à 1h à se propager.

const rest = new REST().setToken(process.env.DISCORD_BOT_TOKEN);

const clientId = process.env.DISCORD_CLIENT_ID;
if (!clientId) {
  throw new Error(messages.deploy.missingClientId);
}

const data = await rest.put(Routes.applicationCommands(clientId), { body: commands });
console.log(messages.deploy.deployedGlobally(data.length));
