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
- **The message the thread started from** (the `**Prompt :** …` echo of `/aineko`, or the summary of `/synthese`) is not
  among the thread's own messages: Discord only puts an empty system message there. It is read separately and put first:
  the `/aineko` prompt becomes a user turn named after whoever ran the command; a summary becomes a user turn
  "(asked for a summary of the channel)" followed by the summary as a model turn. Without it, follow-up questions would
  not know what was asked or summarised. The person who ran the command counts as a participant.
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
- The system instruction gives the **current date and time** (in `TIME_ZONE`) and tells the model to trust it over its
  own knowledge and over web pages, never to tell users they have the wrong year, to add the current year or month to
  news searches and to check publication dates. The model has no clock: without this it believed it was 2025 and
  preferred outdated web pages to the question asked. The same date line is given to `/synthese` (all modes).
- The system instruction ends with the **participants of the thread** (display name, plus username when different), so
  the model can tell that "Alice, what do you think?" or `@Alice` talks to a given person. People who left the server
  or were only mentioned are included.
- Models: main model `GEMINI_MODEL` (default `gemini-3.8-flash`), then `GEMINI_FALLBACK_MODELS` in order (default
  `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`; all four have a free tier, checked 2026-12-19),
  duplicates
  of the main model removed. The next model is tried on HTTP **429** (quota), **503** (overload) or **404** (unknown or
  retired model). Any other error aborts the request. When the whole chain fails, the last error is raised.
- Web search by function calling: one declared tool `web_search(query, recent?, news?)`, run through Tavily (**6**
  results per call, basic depth). Tavily ranks by relevance, not by date, which favours old reference pages, so the
  model may narrow the search: `recent` (`day`, `week`, `month`, `year`) keeps pages published in that period, `news`
  uses Tavily's news topic. Every result carries `published_date` (Tavily's estimate, `null` when unknown; undated
  pages are kept even with `recent`). The key is sent as `Authorization: Bearer`.
- Search rules in the persona: use `recent` / `news` for anything current, look for discussions (forums, Reddit,
  reviews) to learn what people think, compare `published_date` with today's date, and **never conclude that something
  "does not exist" because a search did not find it** (say nothing recent was found, and what was found with its date).
  At most **4 tool rounds** per request. A failing search is logged and the model receives an empty result list.
- Sources are deduplicated by URL and returned next to the text (`{ text, sources }`). They are **never** written in the
  message: they are attached as `sources.md` (see section 5), each with its publication date when known. The persona tells the model not to list them itself.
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

## 7. Slash command `/synthese` — done (unit-tested, not run live)
`/synthese since:<time>` summarises what was said in the **channel or thread where it is typed**, from a start time
up to now. Public answer; works wherever the bot can see the channel and read its history (no new permission or intent).
- **Thread**: when typed in a channel (threads cannot hold threads), the bot opens a thread under the summary message
  named `Synthèse <from> → <to>` and tracks it like an `/aineko` thread, so follow-up questions are answered with the
  summary as context. If the thread cannot be created (permission, limits) the error is logged and the summary stays.
  Typed inside a thread, no new thread is made.
- **Time formats** (`TIME_ZONE`, default `Europe/Paris`, also used to display hours):
  - `14:30` or `14h30`: today, or yesterday when that time has not happened yet today;
  - `2h`, `45m`, `1j`, `1j2h`, `1h30m`: that long ago. **A value ending with a unit letter is an offset**, so `1h30`
    (no unit at the end) is the clock time 01:30. At most 366 days;
  - `19/12 14:30`: this year, or last year when still in the future; `19/12/2025 14:30` and `2026-12-19 14:30` as written.
  - Not understood, impossible (`31/02`, `25:00`) or in the future: ephemeral reply with examples; nothing is read.
- **Reading**: the channel is paged backwards from the newest message and stops once it passes the start time, so only
  the window is read. Hard cap **3000 messages**; above it the newest are kept and the answer says so.
- **Transcript**: one line per message `[HH:MM] Name: text` in the zone, a `--- date ---` line at each day change,
  nicknames looked up as in section 3, mentions as names, replies marked, attachments listed by file name
  (`[pièces jointes : …]`, content not read). System messages and empty messages are skipped. Beyond **400 000
  characters** the oldest lines are dropped (and reported).
- **Modes** (optional `mode`, default `summary`): `summary` = neutral summary only; `opinion` = the summary, then a separate
  section **"🐱 Le mot de Neko"** (at most 5 bullets, 700 characters): *précisions* (clarifies what stayed vague, adds a
  useful piece of information) and *critique* (contradictions, weak reasoning, unsupported claims, unanswered
  questions), facts corrected only when sure, otherwise "à vérifier"; `roast` = `opinion` plus up to 3 lines of teasing
  in Neko's deadpan voice, aimed ONLY at arguments and behaviour in the conversation (bad faith, contradiction,
  off-topic, stubbornness), never at physique, origin, religion, health, beliefs or private life, no insults, and
  none at all when the conversation looks like a real quarrel or a sensitive subject. The modes are chosen by whoever
  types the command.
- **Model call**: one request, no web search, neutral summariser prompt (no persona in `summary`): overview, topics, decisions,
  open questions, names written without `@`, usually under 1500 characters. Model: `summary` uses `GEMINI_SUMMARY_MODEL` (default
  `gemini-3.5-flash-lite`) first, then the chat chain if it fails; `opinion` and `roast` use the chat chain directly
  (opinions need the stronger model).
- **Answer**: `**📝 Synthèse** — N message(s), du <first> au <last>`, plus a warning line when the window was cut, then
  the summary. Within 2000 characters it is the message; otherwise the message is cut and the full text (header
  included) is attached as `synthese.md`. No mention can ping (client default). Errors: missing access or permission
  gets a specific message, anything else the generic one.
- **Privacy**: the text of every message in the window, from people who never spoke to the bot, is sent to Google
  (Gemini). It is not stored by the bot. On the free tier Google may use it to improve its products (paid tier: no).

## 8. Command registration — done
- Both commands (`/aineko`, `/synthese`), per server, automatically: on `clientReady` for every guild the bot is in, and on `guildCreate` for new ones.
  Failures are logged per server and do not stop the others.
- Optional `npm run deploy-commands` (global, up to 1 h to propagate) and `npm run clear-global-commands`. Both need
  `DISCORD_CLIENT_ID`.

## 9. Lifecycle and errors — done
- Startup refuses to continue if `DISCORD_BOT_TOKEN`, `GEMINI_API_KEY` or `TAVILY_API_KEY` is missing, or if
  `TIME_ZONE` is set to an unknown zone.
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
- A long summary is cut in its message (full text in `synthese.md`): follow-up questions in its thread only see the cut
  text, because attachments are not read.
- The bot answers every message of a tracked thread, including people talking to each other (QUESTIONS 1).
- Attachments, images and embeds are ignored: only message text reaches Gemini.
- A restart during an answer leaves its placeholder on "En train de rédiger…", and that text then appears in the
  history as a model turn.
- When the 4 tool rounds are used up and the model still asks for a tool, the answer is empty and the "no answer"
  message is shown.
- Nothing limits how often one person can call the bot, so Gemini and Tavily quotas are shared by everyone.
  `/synthese` on a busy channel is the most expensive call (up to ~100 000 tokens) and has no cooldown either.
- `/synthese` looks up one nickname per distinct author: a busy channel means many parallel requests to Discord.
- `opinion` / `roast`: the opinion is the model's, can be wrong, and the "à vérifier" rule and the teasing limits are
  instructions the model may misapply; not judged on real conversations yet. No web search to back the facts.
- A `/synthese` that exceeds 3000 messages summarises only the newest part (the answer says so).

## Tests
`npm test` covers: thread queue, Discord→Gemini mapping, mentions (resolution, participants, linking, allowed
mentions), history pagination, answer and `sources.md` files, thread store (including restart), Tavily client, time
parsing and formatting (zones, daylight saving, every accepted format), windowed fetching, transcript building, the
model fallback chain, the summary request, and the Discord limits on command definitions.
**Not covered by automated tests**: the tool loop of `gemini/client.js`, the Discord handlers (`aineko`, `messageCreate`,
`synthese`, `answerInThread`) and the startup wiring. `/synthese` and the mentions flow have not been run against a real
server.
