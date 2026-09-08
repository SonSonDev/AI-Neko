import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { messages } from '../strings.js';

// Supprime les commandes globales (utile après être passé à un enregistrement
// par serveur, pour éliminer les doublons commande-globale + commande-serveur).

const rest = new REST().setToken(process.env.DISCORD_BOT_TOKEN);

const clientId = process.env.DISCORD_CLIENT_ID;
if (!clientId) {
  throw new Error(messages.deploy.missingClientId);
}

await rest.put(Routes.applicationCommands(clientId), { body: [] });
console.log(messages.clearGlobalCommands.cleared);
