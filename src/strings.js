export const commandCopy = {
  aineko: {
    name: 'aineko',
    description: 'Démarre une conversation avec Gemini dans un nouveau thread',
    promptOption: {
      name: 'prompt',
      description: 'Ton message pour Gemini',
    },
  },
  synthese: {
    name: 'synthese',
    description: "Résume les messages de ce salon ou thread depuis une heure donnée",
    sinceOption: {
      name: 'since',
      description: 'Heure de départ : 14:30, 2h (il y a 2 h), 45m, 1j, 19/12 14:30 ou 2026-12-19 14:30',
    },
    modeOption: {
      name: 'mode',
      description: 'Style : résumé neutre (défaut), avec avis de Neko, ou avec avis et taquineries',
      choices: [
        { name: 'Résumé seul (neutre)', value: 'summary' },
        { name: 'Résumé + avis de Neko', value: 'opinion' },
        { name: 'Résumé + avis + recadrage', value: 'roast' },
      ],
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
    invalidTimeZone: (zone) => `TIME_ZONE invalide : ${zone} (exemple : Europe/Paris)`,
  },
  synthese: {
    wrongChannelType: "Je ne peux pas lire l'historique de ce salon.",
    invalidTime:
      "Je n'ai pas compris l'heure. Exemples : `14:30`, `14h30`, `2h` (il y a 2 h), `45m`, `1j`, `19/12 14:30`, `2026-12-19 14:30`.",
    futureTime: 'Cette heure est dans le futur.',
    noMessages: (from) => `Aucun message à résumer depuis le ${from}.`,
    header: (count, from, to) => `**📝 Synthèse** — ${count} message(s), du ${from} au ${to}`,
    incomplete: (from) =>
      `⚠️ Conversation trop longue pour tout traiter : la synthèse ne couvre que la fin, à partir du ${from}. Choisis une heure plus récente pour tout couvrir.`,
    noAccess: "Je n'ai pas le droit de lire les messages de ce salon (permissions « Voir le salon » et « Lire l'historique »).",
    commandError: 'Erreur dans /synthese:',
    threadName: (from, to) => `Synthèse ${from} → ${to}`,
    threadReason: (userTag) => `Thread de synthèse démarré par ${userTag}`,
    threadFailed: "Impossible d'ouvrir le thread de la synthèse:",
    timing: (step, ms, detail) => `/synthese — ${step} : ${ms} ms${detail ? ` (${detail})` : ''}`,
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
    modelAnswered: (model, ms) => `Modèle ${model} : réponse en ${ms} ms`,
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
