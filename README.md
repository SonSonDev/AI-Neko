# AI Neko

A Discord bot that lets people talk to Gemini inside dedicated threads. It answers as **Neko**, a lazy, deadpan
cat-girl persona (French), and can search the web when a question needs facts.

## How it works for users
1. Type `/aineko prompt:<text>` in a text channel. The bot posts `**Prompt :** …`, opens a thread under it and
   answers there.
2. Keep writing in that thread: every message gets an answer, with the whole thread as context.
3. Several people can talk in the same thread; the bot sees who said what.
4. Answers longer than 2000 characters are cut and the full text comes as a `reponse.md` attachment.
5. When the answer used web search, the sources are never in the message: they come as a separate `sources.md` attachment.

Only threads created by `/aineko` are watched. Everything else on the server is ignored.

## Requirements
- Node.js 22 or newer (24 LTS recommended, see `.nvmrc`).
- A Discord application with a bot user.
- A Gemini API key whose project can be billed or has credits.
- A Tavily API key (web search).

## Setup
1. **Discord application** (developer portal)
   - Bot tab: create the bot, copy the token, and enable **Message Content Intent** (privileged). Without it message
     text arrives empty and the bot cannot read the conversation.
   - Invite link: scopes `bot` and `applications.commands`. Minimum permissions: View Channels, Send Messages, Create
     Public Threads, Send Messages in Threads, Read Message History (permission integer `309237713920`).
     Add Manage Threads (`326417599488`) only if you want the bot to rename, archive or lock threads later.
2. **Install**
   ```
   npm ci
   cp .env.example .env     # then fill in the three required values
   ```
3. **Run**
   ```
   npm start
   ```
   Slash commands are registered on each server when the bot starts and when it joins a new one; there is nothing to
   deploy by hand.

## Configuration
All settings are environment variables (a `.env` file is loaded automatically). See `.env.example` for the full
commented list.

| Variable | Required | Purpose |
|---|---|---|
| `DISCORD_BOT_TOKEN` | yes | Bot login |
| `GEMINI_API_KEY` | yes | Gemini API |
| `TAVILY_API_KEY` | yes | Web search tool |
| `GEMINI_MODEL` | no | Main model (default `gemini-3.6-flash`) |
| `GEMINI_FALLBACK_MODELS` | no | Comma-separated models tried when the current one answers 429, 503 or 404 |
| `DISCORD_CLIENT_ID` | no | Only for `npm run deploy-commands` and `npm run clear-global-commands` |

The bot exits at startup, with the name of the variable, when a required one is missing.

## Data
The bot writes one file, `data/threads.json`, in its **working directory**: the ids of the threads it manages. Keep that
folder across restarts and updates, otherwise the bot forgets its old threads and stops answering in them. The file
holds ids only, no message text. Messages are read from Discord every time and sent to Gemini and, for web searches,
the search query is sent to Tavily.

## Running it for real
- Run `npm start` under a process manager that restarts it on failure and passes the environment (a systemd unit with
  `EnvironmentFile=` and `WorkingDirectory=` pointing at a persistent folder works well). The bot stops cleanly on
  `SIGINT` and `SIGTERM`.
- One instance only: two instances would both answer every message.
- Logs go to standard output and standard error.

## Development
```
npm run dev     # restart on file change
npm test        # unit tests (node:test, no extra dependency)
```
Use a separate development bot and test server. The tests do not contact Discord, Gemini or Tavily.

## Documentation
| File | Content |
|---|---|
| `docs/BRIEF.md` | why the project exists, audience, constraints |
| `docs/SPEC.md` | exact behaviour, configuration, limits, status |
| `docs/ARCHITECTURE.md` | code map, flows, module boundaries |
| `docs/DECISIONS.md` | decision log, newest first |
| `docs/QUESTIONS.md` | open questions |
| `docs/BACKLOG.md` | known weaknesses and planned improvements |
| `CLAUDE.md` | working rules for the coding assistant |

## Troubleshooting
| Symptom | Likely cause |
|---|---|
| Bot online but answers are empty or it ignores messages | Message Content Intent not enabled |
| `429 RESOURCE_EXHAUSTED … prepayment credits depleted` | Gemini project has no credits; the model chain tries the next model but every one fails the same way |
| `/aineko` missing from the command list | Bot invited without the `applications.commands` scope, or not yet restarted after joining |
| Each command shows twice | Old global commands plus per-server ones: run `npm run clear-global-commands` |
| Thread exists but the bot is silent in it | `data/threads.json` was lost or the bot runs from another working directory |
| A placeholder stays on "En train de rédiger" | The bot stopped while answering; send another message in the thread |
