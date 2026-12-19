# Spec — AI Neko

Status of each item: **done** (implemented and unit-tested or tested live as noted), **partial**, **planned**.
Live testing means a real Discord server and real Gemini/Tavily keys; unit tests never touch the network.

## 1. Slash command `/aineko` — done
- One required string option `prompt`. Available to everyone on any server the bot is in (no role restriction).
- Must be used in a channel that can hold threads. Inside a thread the bot answers privately (ephemeral):
  *this command must be used in a text channel*.
- Flow:
  1. Defer the reply, then edit it into `**Prompt :** <prompt>`.
  2. Start a thread **from that reply message** (`message.startThread`), named after the first 90 characters of the
     prompt. Starting from the message makes Discord show a preview under it instead of an extra system message.
  3. Record the thread id in the store.
  4. Inside the thread, post the placeholder `⏳ En train de rédiger une réponse...`, call Gemini with the prompt, and
     edit the placeholder with the answer.
- If anything fails before the thread exists, the interaction reply becomes a generic error. After the thread exists,
  the error is written in the thread.

## 2. Follow-up messages in tracked threads — done
- Triggered by every `messageCreate` that is: not from a bot, inside a thread, and in a thread the store knows.
- The reply is computed from the **whole thread history** (paginated, 100 per page, oldest first), without truncation
  (explicit decision, see DECISIONS 2026-09-07). The placeholder just posted is excluded from the history.
- Per thread, requests are queued: a second message waits for the first answer, so the history it sends is complete.
  Different threads run in parallel.

## 3. History to Gemini mapping — done
- The bot's own messages become role `model`; every other author becomes role `user`.
- User text is prefixed with the name the person goes by: `Name: text`. The name is the server nickname, looked up once
  per answer (history fetched from the API rarely carries a cached member), then the global name, then the username.
  Two people with the same name are told apart as `Name (username)`.
- A reply to another message becomes `Name (en réponse à Other): text`.
- Mentions are written as names, never as ids: `<@id>` → `@Name`, `<@&id>` → `@Role`, `<#id>` → `#channel`. An id with
  no known name is left as is. This also applies to the bot's own earlier messages.
- System messages and messages with no text (attachment only, embed only) are skipped.
- Consecutive messages of the same role are merged with a newline, because Gemini expects strict alternation.

## 4. Gemini call — done
- System instruction: the persona (`src/gemini/persona.js`, French). Neko is lazy and deadpan, uses "nya" sparingly,
  answers in French, uses Discord markdown without `#` headings, stays concise, cites sources at the end. The personality
  affects vocabulary only: no filler lines that act out the character. Literal traits of the original character are
  deliberately excluded.
- The system instruction ends with the **participants of the thread** (display name, plus username when different), so
  the model can tell that "Alice, what do you think?" or `@Alice` talks to a given person. People who left the server
  or were only mentioned are included.
- Models: main model `GEMINI_MODEL` (default `gemini-3.6-flash`), then `GEMINI_FALLBACK_MODELS` in order, duplicates
  of the main model removed. The next model is tried on HTTP **429** (quota), **503** (overload) or **404** (unknown or
  retired model). Any other error aborts the request. When the whole chain fails, the last error is raised.
- Web search by function calling: one declared tool `web_search(query)`, run through Tavily (3 results per call).
  At most **4 tool rounds** per request. A failing search is logged and the model receives an empty result list.
- Sources are deduplicated by URL and returned next to the text (`{ text, sources }`). They are **never** written in the
  message: they are attached as `sources.md` (see section 5). The persona tells the model not to list them itself.
- The model turn that carries a function call is pushed back unchanged to keep its `thought_signature`.

## 5. Answer delivery — done
- **Mentions out.** The model writes `@Name` exactly as listed; the bot turns it into a real mention `<@id>`
  (case-insensitive, longest name first, whole words only, username accepted as an alias, never inside code spans or
  blocks). Names that are not participants stay plain text. The bot never mentions itself.
- **Who can be pinged.** The client default allows no mention at all (no `@everyone`, `@here`, role, or reply ping).
  An answer allows exactly the users it mentions, nobody else. This also covers the echoed `**Prompt :** …`.
- An answer with no mention replaces the placeholder by **editing** it. An answer that mentions someone is sent as a
  **new message** and the placeholder is deleted, because a mention added by an edit does not notify (to our knowledge,
  not verified live; see DECISIONS 2026-12-19). The new message lands after any message posted meanwhile.
- Answer ≤ 2000 characters: delivered as above.
- **Files** are always Markdown: `reponse.md` (full text of a long answer) and `sources.md` (numbered list: linked
  title and a short excerpt, up to 300 characters). `sources.md` is attached whenever the search returned sources,
  whatever the answer length.
- Longer: the message holds a notice plus the beginning of the answer, ends with `…`, stays ≤ 2000 characters, and the
  full text is attached as `reponse.md` (with readable `@Name`, not raw ids). Linking mentions happens before the cut,
  because `<@id>` is longer than `@Name`.
- Empty answer: *Je n'ai pas de réponse à donner pour l'instant.*

## 6. Persistence — done
- `data/threads.json` in the working directory: a JSON array of thread ids, created on first write, loaded lazily on
  first use. Survives restarts. Ids are never removed (see BACKLOG).
- No message content is stored by the bot.

## 7. Command registration — done
- Per server, automatically: on `clientReady` for every guild the bot is in, and on `guildCreate` for new ones.
  Failures are logged per server and do not stop the others.
- Optional `npm run deploy-commands` (global, up to 1 h to propagate) and `npm run clear-global-commands`. Both need
  `DISCORD_CLIENT_ID`.

## 8. Lifecycle and errors — done
- Startup refuses to continue if `DISCORD_BOT_TOKEN`, `GEMINI_API_KEY` or `TAVILY_API_KEY` is missing.
- Discord client errors and unhandled rejections are logged and the process keeps running.
- `SIGINT` / `SIGTERM`: the client is destroyed and the process exits with code 0.

## Configuration
See `.env.example` (commented) and the table in `README.md`.

## Discord requirements
- Gateway intents: Guilds, GuildMessages, **MessageContent** (privileged; enable it in the developer portal).
- Permissions: View Channels, Send Messages, Create Public Threads, Send Messages in Threads, Read Message History.
  Permission integer `309237713920`. Manage Threads (`326417599488`) is only needed for future thread management.

## Known limits
- A prompt longer than about 1980 characters makes `/aineko` fail: the `**Prompt :** …` message exceeds 2000
  characters. Found by reading the code, not reproduced live. See QUESTIONS and BACKLOG.
- The full history is sent on every message. A very long thread eventually hits the model's context limit or becomes
  slow and costly. Accepted for now (DECISIONS 2026-09-07).
- In a thread, the person who typed the `/aineko` prompt is not named in the history: the first message is the bot's
  `**Prompt :** …` echo, seen as a model turn without author (BACKLOG).
- The bot answers every message of a tracked thread, including people talking to each other (QUESTIONS 1).
- Attachments, images and embeds are ignored: only message text reaches Gemini.
- A restart during an answer leaves its placeholder on "En train de rédiger…", and that text then appears in the
  history as a model turn.
- When the 4 tool rounds are used up and the model still asks for a tool, the answer is empty and the "no answer"
  message is shown.
- Nothing limits how often one person can call the bot, so Gemini and Tavily quotas are shared by everyone.

## Tests
`npm test` covers: thread queue, Discord→Gemini mapping, mentions (resolution, participants, linking, allowed
mentions), history pagination, answer truncation, thread store (including restart), Tavily client. **Not covered by automated tests**: `gemini/client.js` (model chain, tool loop),
the Discord handlers, and the startup wiring; these were tested live (the model chain with a real 429) but have no
regression test.
