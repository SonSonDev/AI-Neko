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
- Limite configurable de l'historique envoyé (si l'historique complet devient un problème de quota/latence en usage réel)

## Modèles et tarification
- La doc officielle (`ai.google.dev/gemini-api/docs/rate-limits`) ne publie pas de liste statique des modèles gratuits : les limites RPM/TPM/RPD sont spécifiques au projet et visibles en direct sur [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit) (page authentifiée) — s'y référer plutôt qu'à des blogs tiers, qui se sont avérés peu fiables sur ce sujet dans cette conversation
- Modèles confirmés disponibles sur ce compte (via `ai.models.list()`), non-exhaustif : `gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.5-flash-lite`, `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemini-3.1-flash-lite`, `gemini-3.5-flash`, `gemini-3.6-flash`, `gemini-3.7-flash`, `gemini-3.8-flash`, entre autres

## Sécurité
- `.env` contient `GEMINI_API_KEY` et `DISCORD_BOT_TOKEN` → ne jamais commit, `.gitignore` en place

## Permissions Discord requises
- Scopes OAuth2 (lien d'invitation) : `bot`, `applications.commands`
- Permissions bot minimales : View Channels, Send Messages, Create Public Threads, Send Messages in Threads, Read Message History → bitfield `309237713920`
- Optionnel (renommer/archiver/verrouiller threads) : + Manage Threads → bitfield `326417599488`
- Intent privilégié à activer sur le portail développeur (Bot → Privileged Gateway Intents) : **Message Content Intent** (obligatoire, sinon `message.content` arrive vide)
- Éditer/supprimer ses propres messages : aucune permission spéciale requise, un bot peut toujours modifier/supprimer ses propres messages (contrairement à ceux des autres, qui nécessiteraient `Manage Messages`)

## État actuel de l'implémentation

### Arborescence (isolée par domaine : discord / gemini / tavily)
```
src/
├── index.js                 # point d'assemblage : env check + wiring + login
├── strings.js               # tous les textes (copie Discord, logs, commande)
├── threadQueue.js           # utilitaire générique (verrou par clé)
├── discordToGemini.js       # pont : messages Discord → contents Gemini
├── discord/
│   ├── client.js            # instanciation du Client (intents/partials)
│   ├── commands.js          # définition de /aineko
│   ├── deployCommands.js    # script optionnel (déploiement global)
│   ├── clearGlobalCommands.js
│   ├── replies.js           # pagination historique + découpage réponses >2000 car.
│   ├── threadStore.js       # persistance des threads suivis (data/threads.json)
│   └── handlers/
│       ├── registerCommands.js  # clientReady + guildCreate
│       ├── aineko.js            # handler /aineko
│       ├── messageCreate.js     # handler des messages de suivi
│       ├── answerInThread.js    # logique partagée placeholder→réponse/erreur
│       └── lifecycle.js         # logs d'erreur + arrêt propre (SIGINT/SIGTERM)
├── gemini/
│   ├── client.js            # askGemini() + boucle de function calling
│   ├── persona.js           # system_instruction
│   └── webSearchTool.js     # déclaration + exécution de l'outil (seul pont vers tavily/)
└── tavily/
    └── client.js            # client REST Tavily, pur, sans dépendance discord/gemini
```
Principe : chaque dossier ignore les détails internes des autres — `tavily/` ne connaît rien de Gemini, `gemini/` ne connaît rien de Discord (le seul lien vers Tavily passe par `webSearchTool.js`), `discord/` appelle juste `askGemini(contents)` sans savoir comment la réponse est produite.

### Comportement
- `discord/threadStore.js` : persistance JSON des threads créés par le bot
- `gemini/client.js` : modèle par défaut `gemini-3.6-flash` (surchargeable via `GEMINI_MODEL`), avec **bascule automatique** sur une chaîne de modèles de secours (`GEMINI_FALLBACK_MODELS`, ordre voulu par l'utilisateur : `gemini-3.5-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.0-flash`) si le modèle courant renvoie 429 (quota atteint), 503 (surcharge temporaire) ou 404 (modèle inexistant/retiré) — `gemini-2.0-flash` n'apparaît pas dans la liste des modèles confirmés disponibles sur ce compte, d'où la prise en charge du 404 pour sauter au suivant sans casser la chaîne ; testé en conditions réelles, un vrai 429 a déclenché la bascule avec succès ; recherche web via **function calling** (le grounding natif `googleSearch` de Gemini a été abandonné — indisponible/non fonctionnel sur ce compte) — Gemini décide quand appeler l'outil `web_search` (déclaré dans `webSearchTool.js`), qui interroge **Tavily** (3 résultats max par recherche) ; boucle jusqu'à 4 tours d'appels d'outils ; sources dédupliquées et plafonnées à 5 dans le pied de réponse (`**Sources :**`)
- Point technique important : le tour du modèle contenant l'appel de fonction doit être renvoyé **tel quel** (`response.candidates[0].content`, pas reconstruit à la main) pour conserver le `thought_signature` exigé par l'API entre deux appels — sinon erreur 400
- `gemini/persona.js` : instruction système — persona "Neko", ton blasé/fainéant inspiré de Yaniko Satō ("Yanineko", *Chainsmoker Cat*), tic verbal "nya"/"nyaaaa" (nombre de "a" variable), règles de formatage Discord, consignes de recherche (croiser les sources, chercher aussi en japonais/chinois si le sujet en vient probablement) ; les traits littéraux du personnage (cigarette, hygiène, cracher) ont été volontairement exclus ; la personnalité n'affecte QUE le vocabulaire — pas de phrases de remplissage mettant en scène le personnage (ex: pas de plainte sur l'effort à fournir)
- `discordToGemini.js` : fusionne les messages consécutifs de même rôle (ex: 2 personnes qui écrivent avant que le bot ait répondu) avec préfixe du pseudo, pour respecter l'alternance stricte user/model attendue par l'API
- `discord/replies.js` : pagination pour récupérer tout l'historique d'un thread (l'API Discord limite à 100 messages par appel), et découpage des réponses Gemini > 2000 caractères (message tronqué + fichier `.txt` complet en pièce jointe)
- `threadQueue.js` : verrou (queue) par thread — si un 2e message arrive avant la fin du traitement du 1er, il attend son tour au lieu de déclencher une requête Gemini concurrente sur un historique pas à jour
- Pattern de réponse : le bot poste un message "⏳ en train de rédiger une réponse..." qui réserve la place dans l'ordre chronologique du thread, puis l'édite avec la réponse finale une fois reçue de Gemini — factorisé dans `discord/handlers/answerInThread.js`, utilisé par `/aineko` et par les messages de suivi
- `/aineko` : le thread est créé via `message.startThread()` sur le message de réponse (`**Prompt :** ...`) plutôt que via `channel.threads.create()` — Discord affiche le thread en aperçu sous le message au lieu de poster en plus un message système "X a commencé un fil"
- Gestion d'erreur Gemini/contenu : toujours reportée **dans le thread** (édition du placeholder), jamais seulement en réponse éphémère à l'utilisateur — évite un placeholder bloqué indéfiniment si l'appel Gemini échoue après la création du thread
- Enregistrement des commandes : automatique par serveur au démarrage du bot (`clientReady`) et à chaque nouveau serveur rejoint (`guildCreate`) — `npm run deploy-commands` reste disponible mais optionnel, pour un déploiement global (propagation ~1h)
- Gestion d'erreurs : try/catch sur tous les handlers (interactions, messages, enregistrement de commandes), validation des variables d'env au démarrage (`DISCORD_BOT_TOKEN`, `GEMINI_API_KEY`, `TAVILY_API_KEY`), messages d'erreur renvoyés à l'utilisateur, arrêt propre sur SIGINT/SIGTERM, filet de sécurité sur `unhandledRejection`

## Blocage actuel
- Le bot démarre et répond correctement (intents, commandes, threads testés), mais les appels Gemini échouent avec `429 RESOURCE_EXHAUSTED — prepayment credits depleted` : le projet Google Cloud/AI Studio lié à la clé API est en mode facturation prépayée sans crédit, pas sur le Free Tier classique
- Action requise côté utilisateur : vérifier/configurer le tier de facturation sur [AI Studio](https://ai.studio/projects), soit en ajoutant des crédits, soit en utilisant une clé rattachée à un projet resté en Free Tier
- Une fois résolu, ajuster `GEMINI_MODEL` dans `.env` selon le modèle réellement disponible pour ce projet (à vérifier en conditions réelles plutôt que sur la base de suppositions)
- ~~Point d'attention : le grounding Google Search...~~ → abandonné, remplacé par Tavily (voir ci-dessus)
- **Facturation Gemini résolue** : testé en conditions réelles (hors Discord), le modèle `gemini-3.6-flash` + function calling + Tavily fonctionnent correctement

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
- 2026-09-08 : remplacement du grounding Google Search par du function calling Gemini + Tavily (`TAVILY_API_KEY` ajoutée aux variables requises) ; testé et fonctionnel en conditions réelles
- 2026-09-08 : réorganisation complète du code en dossiers isolés par domaine (`discord/`, `gemini/`, `tavily/`), `index.js` réduit à un point d'assemblage ; testé (`gemini/client.js` fonctionne après le déplacement)
- 2026-09-08 : persona resserrée — la personnalité n'affecte que le vocabulaire, plus de phrases de remplissage mettant en scène le personnage (ex: plainte sur l'effort à fournir)
- 2026-09-08 : correction `/aineko` — thread créé depuis le message de réponse (`message.startThread()`) au lieu d'un thread flottant du salon, pour éviter le message système en double ("X a commencé un fil")
- 2026-09-08 : ajout de la bascule automatique de modèle Gemini sur erreur 429/503 (`GEMINI_FALLBACK_MODELS`) ; testé en conditions réelles avec un vrai 429 sur `gemini-3.6-flash`
- 2026-09-08 : chaîne de secours réordonnée selon la préférence utilisateur (3.6 → 3.5 → 3.1 lite → 3.5 lite → 2.5 → 2.0) ; ajout du 404 comme déclencheur de bascule (`gemini-2.0-flash` n'étant pas confirmé disponible sur ce compte)
