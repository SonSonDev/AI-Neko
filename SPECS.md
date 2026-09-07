# AI Neko — Bot Discord

## Vision
Bot Discord permettant de discuter avec Gemini AI dans des threads dédiés, créés via une commande slash.

## Fonctionnalités
1. Commande slash `/aineko prompt:<texte>`
   - Crée un thread (dans le salon où la commande est lancée)
   - Envoie `prompt` à Gemini, poste la réponse dans le thread
2. Le bot garde la liste des threads qu'il a créés de cette manière (persistée, survit aux redémarrages)
3. Dans ces threads uniquement : chaque nouveau message (hors messages du bot lui-même) déclenche une requête à Gemini avec le contexte de la conversation, et la réponse est postée dans le thread

## Stack
- Runtime : **Node.js + discord.js** (confirmé)
- IA : API Gemini (clé déjà présente dans `.env`)
- Persistance : fichier JSON local listant les threads gérés (par défaut — SQLite si besoin de monter en charge)

## Faisabilité — ✅ aucun blocage technique
- Slash commands : natif Discord API
- Création de thread depuis une interaction : natif (`channel.threads.create`)
- Écoute des messages d'un thread : natif via l'event `messageCreate`, filtré par appartenance à la liste des threads suivis
- Appel Gemini : SDK officiel disponible pour Node et Python
- Complexité principale : gestion du contexte de conversation envoyé à Gemini, et persistance de la liste des threads entre redémarrages

## Hypothèses par défaut (à confirmer/ajuster)
- Contexte envoyé à Gemini : **historique complet du thread, sans troncature** (décision explicite de l'utilisateur — implémenté via pagination, voir plus bas)
- `/aineko` utilisable par tout le monde (pas de restriction de rôle pour l'instant)
- Un thread = une conversation avec Gemini, pas de mémoire partagée entre threads
- Modèle Gemini : en attente de clarification du tier de facturation du projet (voir « Blocage actuel »)

## Pistes futures (hors scope actuel)
- Envoi de fichiers/images à Gemini (l'API est multimodale, mais non branché sur les pièces jointes Discord)
- Emojis personnalisés du serveur dans les réponses du bot
- Retry automatique avec backoff sur les erreurs 429 (rate limit) de l'API Gemini
- Limite configurable de l'historique envoyé (si l'historique complet devient un problème de quota/latence en usage réel)

## Sécurité
- `.env` contient `GEMINI_API_KEY` et `DISCORD_BOT_TOKEN` → ne jamais commit, `.gitignore` en place

## Permissions Discord requises
- Scopes OAuth2 (lien d'invitation) : `bot`, `applications.commands`
- Permissions bot minimales : View Channels, Send Messages, Create Public Threads, Send Messages in Threads, Read Message History → bitfield `309237713920`
- Optionnel (renommer/archiver/verrouiller threads) : + Manage Threads → bitfield `326417599488`
- Intent privilégié à activer sur le portail développeur (Bot → Privileged Gateway Intents) : **Message Content Intent** (obligatoire, sinon `message.content` arrive vide)
- Éditer/supprimer ses propres messages : aucune permission spéciale requise, un bot peut toujours modifier/supprimer ses propres messages (contrairement à ceux des autres, qui nécessiteraient `Manage Messages`)

## État actuel de l'implémentation
- Scaffold Node.js/discord.js/@google/genai créé et dépendances installées
- `src/threadStore.js` : persistance JSON (`data/threads.json`) des threads créés par le bot
- `src/gemini.js` : wrapper d'appel à l'API Gemini (modèle par défaut `gemini-3.6-flash` — `gemini-2.5-flash` n'est plus disponible pour les nouveaux comptes, l'API recommande `gemini-3.6-flash` ; surchargeable via `GEMINI_MODEL`)
- `src/deploy-commands.js` : enregistre la commande `/aineko` (globale, ou sur un serveur si `DISCORD_GUILD_ID` est défini pour un déploiement instantané en dev)
- `src/index.js` : bot — gère `/aineko`, crée le thread, envoie le prompt initial à Gemini, puis écoute les messages des threads suivis
- `src/commands.js` : définition partagée de la commande `/aineko` (utilisée par `index.js` et `deploy-commands.js`)
- `src/strings.js` : tous les textes centralisés (messages Discord utilisateur, templates de logs, textes de la commande) — un seul endroit à modifier pour changer un message
- `src/persona.js` : instruction système (`system_instruction`) envoyée à Gemini — persona "Neko", ton blasé/fainéant inspiré de Yaniko Satō ("Yanineko", *Chainsmoker Cat*), tic verbal "nya"/"nyaaaa" (nombre de "a" variable), règles de formatage Discord, consignes de recherche (croiser les sources, chercher aussi en japonais/chinois si le sujet en vient probablement) ; les traits littéraux du personnage (cigarette, hygiène, cracher) ont été volontairement exclus car inadaptés à un bot destiné à un usage général
- `src/gemini.js` : grounding activé via l'outil `googleSearch` de l'API Gemini — le bot peut chercher sur le web au lieu de répondre uniquement de mémoire ; les sources utilisées sont extraites de `groundingMetadata` et ajoutées en pied de réponse (`**Sources :**` + liens)
- `src/geminiFormat.js` : construit le tableau `contents` envoyé à Gemini à partir des messages Discord — fusionne les messages consécutifs de même rôle (ex: 2 personnes qui écrivent avant que le bot ait répondu) avec préfixe du pseudo, pour respecter l'alternance stricte user/model attendue par l'API
- `src/discordHelpers.js` : pagination pour récupérer tout l'historique d'un thread (l'API Discord limite à 100 messages par appel), et découpage des réponses Gemini > 2000 caractères (message tronqué + fichier `.txt` complet en pièce jointe)
- `src/threadQueue.js` : verrou (queue) par thread — si un 2e message arrive avant la fin du traitement du 1er, il attend son tour au lieu de déclencher une requête Gemini concurrente sur un historique pas à jour
- Pattern de réponse : le bot poste un message "⏳ en train de rédiger une réponse..." qui réserve la place dans l'ordre chronologique du thread, puis l'édite avec la réponse finale une fois reçue de Gemini — factorisé dans `answerInThread()` (index.js), utilisé par `/aineko` et par les messages de suivi
- Gestion d'erreur Gemini/contenu : toujours reportée **dans le thread** (édition du placeholder), jamais seulement en réponse éphémère à l'utilisateur — évite un placeholder bloqué indéfiniment si l'appel Gemini échoue après la création du thread
- Enregistrement des commandes : automatique par serveur au démarrage du bot (`clientReady`) et à chaque nouveau serveur rejoint (`guildCreate`) — `npm run deploy-commands` reste disponible mais optionnel, pour un déploiement global (propagation ~1h)
- Gestion d'erreurs : try/catch sur tous les handlers (interactions, messages, enregistrement de commandes), validation des variables d'env au démarrage, messages d'erreur renvoyés à l'utilisateur, arrêt propre sur SIGINT/SIGTERM, filet de sécurité sur `unhandledRejection`

## Blocage actuel
- Le bot démarre et répond correctement (intents, commandes, threads testés), mais les appels Gemini échouent avec `429 RESOURCE_EXHAUSTED — prepayment credits depleted` : le projet Google Cloud/AI Studio lié à la clé API est en mode facturation prépayée sans crédit, pas sur le Free Tier classique
- Action requise côté utilisateur : vérifier/configurer le tier de facturation sur [AI Studio](https://ai.studio/projects), soit en ajoutant des crédits, soit en utilisant une clé rattachée à un projet resté en Free Tier
- Une fois résolu, ajuster `GEMINI_MODEL` dans `.env` selon le modèle réellement disponible pour ce projet (à vérifier en conditions réelles plutôt que sur la base de suppositions)
- Point d'attention : le grounding Google Search (`googleSearch`) a son propre quota/coût côté API, potentiellement plus restrictif que `generateContent` seul — à vérifier une fois la facturation réglée

## Historique des décisions
- 2026-09-07 : spec initiale rédigée à partir de la demande de l'utilisateur
- 2026-09-07 : stack confirmée → Node.js + discord.js
- 2026-09-07 : scaffold + implémentation initiale du bot écrits
- 2026-09-07 : enregistrement des commandes basculé vers un mode automatique par serveur (au lieu d'un déploiement manuel global/par `DISCORD_GUILD_ID`)
- 2026-09-07 : modèle par défaut changé pour `gemini-3.6-flash` (`gemini-2.5-flash` retiré pour les nouveaux comptes)
- 2026-09-07 : gestion d'erreurs renforcée sur tous les handlers + arrêt propre du process
- 2026-09-07 : ajout de `npm run clear-global-commands` pour nettoyer les doublons commande-globale + commande-serveur (résidu de l'ancien flux de déploiement)
- 2026-09-07 : centralisation de tous les textes (messages, logs, copie de commande) dans `src/strings.js`
- 2026-09-07 : passage à l'historique complet du thread (pagination) au lieu d'un cap à 50 messages, sur demande explicite de l'utilisateur
- 2026-09-07 : ajout de la fusion des messages consécutifs de même rôle (`geminiFormat.js`) pour respecter l'alternance stricte attendue par Gemini
- 2026-09-07 : ajout d'un verrou par thread (`threadQueue.js`) pour éviter les requêtes Gemini concurrentes sur un même thread
- 2026-09-07 : passage au pattern message placeholder édité (au lieu du simple indicateur de frappe)
- 2026-09-07 : ajout du découpage des réponses > 2000 caractères (troncature + fichier `.txt` joint)
- 2026-09-07 : ajout d'une persona ("Neko", `system_instruction` Gemini) inspirée de Yaniko Satō (*Chainsmoker Cat*) — ton/attitude repris, traits littéraux du personnage exclus ; tic verbal limité à "nya"/"nyaaaa" (longueur aléatoire)
- 2026-09-07 : activation du grounding Google Search côté Gemini (réponses appuyées sur de vraies recherches web, sources citées) + consigne de chercher en japonais/chinois selon le sujet
- 2026-09-07 : correction — les erreurs après création du thread sont désormais toujours postées/éditées dans le thread (plus de placeholder bloqué / erreur visible seulement en éphémère) ; logique factorisée dans `answerInThread()`
