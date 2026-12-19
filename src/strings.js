export const commandCopy = {
  aineko: {
    name: 'aineko',
    description: 'Démarre une conversation avec Gemini dans un nouveau thread',
    promptOption: {
      name: 'prompt',
      description: 'Ton message pour Gemini',
    },
  },
};

export const messages = {
  bot: {
    connected: (tag) => `Connecté en tant que ${tag}`,
    missingEnvVar: (key) => `Variable d'environnement manquante : ${key}`,
    commandsRegistered: (ok, total) => `Commandes enregistrées sur ${ok}/${total} serveur(s).`,
    commandsRegisterFailedOnGuild: "Échec d'enregistrement des commandes sur un serveur:",
    commandsRegisteredOnNewGuild: (guildName) => `Commandes enregistrées sur le nouveau serveur ${guildName}.`,
    commandsRegisterFailedOnNamedGuild: (guildName) => `Échec d'enregistrement des commandes sur ${guildName}:`,
    clientError: 'Erreur du client Discord:',
    unhandledRejection: 'Unhandled rejection:',
    shuttingDown: (signal) => `Signal ${signal} reçu, arrêt du bot...`,
    notifyFailedAfterError: "Impossible de notifier l'utilisateur de l'erreur:",
  },
  aineko: {
    wrongChannelType: 'Cette commande doit être utilisée dans un salon textuel (pas dans un thread).',
    threadReason: (userTag) => `Thread aineko démarré par ${userTag}`,
    promptPosted: (prompt) => `**Prompt :** ${prompt}`,
    commandError: 'Erreur dans /aineko:',
  },
  gemini: {
    noAnswer: "Je n'ai pas de réponse à donner pour l'instant.",
    genericError: 'Une erreur est survenue, réessaie plus tard.',
    threadHandlerError: 'Erreur dans messageCreate:',
    placeholderDeleteFailed: 'Impossible de supprimer le message "en train de rédiger":',
    threadHandlerErrorReply: 'Erreur en contactant Gemini, réessaie plus tard.',
    thinking: '⏳ *En train de rédiger une réponse...*',
    longAnswerNotice: '📄 La réponse est trop longue pour un seul message, la voici tronquée (fichier complet en pièce jointe) :',
  },
  deploy: {
    missingClientId: 'DISCORD_CLIENT_ID manquant dans .env',
    deployedGlobally: (count) => `${count} commande(s) déployée(s) globalement.`,
  },
  clearGlobalCommands: {
    cleared: 'Commandes globales supprimées.',
  },
};
