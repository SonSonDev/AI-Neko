# CLAUDE.md — AI Neko (JavaScript, Node, Discord bot + Gemini)

## Context
- Talk to the developer in French. Code, identifiers, comments, docs and commit messages in English.
  The text the bot shows to Discord users (`src/strings.js`, the persona) is French on purpose: it is product copy.
- Personal tool (small audience, no CI): unit tests on logic, no pipeline.
- Runs as one long-lived Node process on any host that keeps a persistent working directory.

## Stack (checked 2026-12-19 on the npm registry — re-check online before upgrading or adding anything)
- Node 24 LTS (`.nvmrc`), `engines` >= 22. Plain JavaScript, ES modules, no build step.
- discord.js 14.27.0 (latest 14.28.1). Intents: Guilds, GuildMessages, MessageContent (privileged).
- @google/genai 2.21.0 (latest 3.12.0, a major behind — read the migration notes before upgrading).
- dotenv 17.4.2 (latest 18.0.10, a major behind).
- Tavily REST API through `fetch` (no SDK). Tests: `node:test` (built in, no dependency).
- **Library policy**: anything not listed needs approval. Before adding: latest stable version, maintenance,
  publisher, licence; prefer official/first-party; say what was added and why; log it in docs/DECISIONS.md.
  No linter or formatter yet (see docs/BACKLOG.md): choose and log one before adding.
- **Version freshness**: at the start of a session touching dependencies and at each milestone, run `npm outdated`
  and report what is behind. Never claim "verified" without checking online that session.

## Project documentation
- @docs/BRIEF.md — goal, audience, constraints (the why)
- @docs/SPEC.md — behaviour, configuration, limits, status
- `docs/ARCHITECTURE.md` — code map, data flows, module boundaries (read when touching structure)
- `docs/DECISIONS.md` — decision log, newest first
- `docs/QUESTIONS.md` — doubtful behaviours awaiting an answer
- `docs/BACKLOG.md` — known weaknesses and prioritised improvements
- **Docs are always in sync with the code, without being asked, in the same change:**
  behaviour or configuration → SPEC (and `.env.example`) · structure → ARCHITECTURE · any technical or product
  choice (even in discussion) → DECISIONS. End each task by stating which docs were updated (or none).
  If doc and code disagree, say so.
- Context budget: only BRIEF and SPEC are `@`-imported; each doc < ~400 lines; archive old decisions in `docs/archive/`.

## Architecture rules
- Folders are isolated by domain and know nothing of each other's internals:
  `discord/` (everything Discord), `gemini/` (model calls, persona, tool declaration), `tavily/` (search REST client).
- `tavily/` knows neither Gemini nor Discord. `gemini/` knows nothing of Discord; its only link to `tavily/` is
  `gemini/webSearchTool.js`. `discord/` calls `askGemini(contents)` and never knows how the answer is produced.
- `src/index.js` only checks the environment and wires things together. No logic there.
- Every user-visible text and every log message lives in `src/strings.js`. No inline French in handlers.
- Pure logic (message mapping, truncation, queueing) takes plain data, has no network access and has a unit test.
- The model turn that holds a function call must be pushed back **unchanged** (`response.candidates[0].content`):
  rebuilding it loses the `thought_signature` and the API answers 400.
- Errors after a thread exists are reported **inside the thread** (edit the placeholder), never only as an
  ephemeral reply. A handler must never crash the process: catch, log, tell the user, continue.
- Fail loudly at startup on missing configuration. Files stay under ~400 lines. Prefer deleting code to commenting
  it out. Comments explain why.

## Quality gates (a task is not done until these pass; say which were run)
- `npm test`. A behaviour change in pure logic needs a test that fails without the change.
- For anything that touches Discord or Gemini for real, say plainly if it was only unit-tested and not run live
  (the bot needs a real token; nothing is mocked end to end).

## Data safety & security
- No secrets in git: `DISCORD_BOT_TOKEN`, `GEMINI_API_KEY`, `TAVILY_API_KEY` come from the environment. `.env` stays
  ignored; commit `.env.example` with placeholders only. Never read, print or log a token or a key.
- `data/threads.json` (ids of tracked threads) is runtime data: ignored by git.
- Never put private information (personal paths, names, e-mails, hostnames, IPs, domains, Discord ids) in docs, code,
  comments, tests or commits: use placeholders (`example.com`, `change-me-…`). Use the `privacy-audit` skill before a
  first push.
- Use a separate development bot and test server. Never point a development run at the production `data/` folder.
- Confirm before any destructive action on data (deleting `data/`, clearing global commands on a live bot).

## Working agreement
- Ask when it is the developer's call (product behaviour, scope, new dependency); decide and say so when there is a
  conventional answer. Give a recommendation, not a survey. Questions go through `AskUserQuestion`, one at a time,
  recommended option first.
- Small reviewable steps; one logical change per commit, imperative English message; commit only when asked. No Claude
  attribution in commit messages or PR descriptions.
- Check whether discord.js, the Gemini SDK or Node already does it before building.
- Milestone check (each release or ~20 commits): stale deps, dead code, files > 400 lines, docs size, untested logic,
  TODOs — report briefly, don't refactor unasked (`/project-checkpoint`).

## Commands
- `npm start` — run the bot (loads `.env` through dotenv). `npm run dev` — same with `--watch` (restarts on change).
- `npm test` — all unit tests (`node --test`, files in `test/`).
- `TIME_ZONE` (default `Europe/Paris`) drives `/synthese` time parsing and display; time logic stays in `src/time.js`.
- `npm run deploy-commands` — optional global command deployment (needs `DISCORD_CLIENT_ID`; propagates in up to 1 h).
- `npm run clear-global-commands` — remove global commands (fixes duplicates after moving to per-server registration).
- Without `data/` the bot starts with an empty list of tracked threads; it creates the folder on first write.
