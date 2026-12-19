# Decisions

Newest first. Each entry: what was decided and why. The first entries date from before this log existed and were
recovered from the former `SPECS.md`.

## 2026-12-19 — Web search that can ask for recent results
Seen live: asked what players think of a recent game update, the bot searched, got old reference pages (release
timeline up to early 2025) and answered that the version "does not exist yet". Causes found (see the previous entry for
the date): the search sent only `query` and `max_results: 3`, so Tavily used the general topic, no date filter and
relevance ranking; results carried no date; 3 short snippets per search; nothing stopped the model from turning an empty
search into a denial. Decided with the developer (all of it):
- `web_search` gains optional `recent` and `news`, chosen by the model; results are requested with
  `include_published_date` and passed to the model and into `sources.md`.
- 6 results per search (Tavily bills basic searches per request, not per result).
- Persona rules: use the freshness options, look for discussions for opinion questions, compare dates with today, never
  assert that something does not exist because a search missed it.
- Authentication moved to `Authorization: Bearer`, the only form in Tavily's current reference (the body `api_key`
  worked but is not documented there).
- Not done: `filter_by_published_date` (would drop undated results) and domain filters; Tavily's date is an estimate.
- Not run against Tavily from the dev machine (BACKLOG).

## 2026-12-19 — Give the model today's date
Seen live: asked the date, the bot answered that it was 2025 and that 19 December 2026 "is still in the future", after
searching the web for "today's date" and trusting stale pages. Cause: the model has no clock and nothing in the prompt
said what day it is. Fix: `buildSystemInstruction` adds "Date et heure actuelles : …" (from the server clock, in
`TIME_ZONE`, recomputed on each request) plus guidance: trust it over memory and web pages, add the year or month to news
searches, check publication dates, say so when nothing recent is found. Same date line for `/synthese`.
Not done: a freshness filter on the Tavily search itself (BACKLOG).

## 2026-12-19 — Thread under the `/synthese` summary, and the thread starter reaches the model
Developer's request (after seeing that no thread was opened, which had been stated beforehand): open a thread under the
summary where the bot answers, as with `/aineko`. Decided with the developer: a tracked thread that answers.
- Created with `message.startThread()` on the summary reply, like `/aineko`; skipped inside a thread (Discord forbids
  nesting); a failure is logged and does not lose the summary.
- **Found while doing it**: the message a thread starts from is not part of the thread's messages (discord.js marks the
  thread-starter message as a system message with empty content). So for `/aineko` threads too the bot never saw the
  original prompt in follow-ups. Fix: read it with `thread.fetchStarterMessage()` and turn it into the first turns
  (`buildStarterTurns`); the asker comes from `interactionMetadata.user` and becomes a participant. This also resolves
  the earlier backlog item about not naming who started an `/aineko` thread.
- Not run against Discord yet; based on discord.js source and typings (BACKLOG).

## 2026-12-19 — `/synthese` modes: neutral, opinion, teasing
(Option and mode ids are English, on the developer's request: `since`, `mode` with `summary`, `opinion`, `roast`. The
labels shown to users in Discord stay French. The command name `/synthese` and the time formats are unchanged.)
Developer's request: the summary could also add information, an opinion, a critique, a clarification, or put the people
talking back in their place. Decided with the developer (3 modes, teasing included), applying my recommendation:
- Optional `mode`: `summary` (default, neutral), `opinion`, `roast`. Neutral stays the default so a plain summary is
  always available and the public channel is never roasted by surprise.
- The opinion is a **separate, labelled section** ("Le mot de Neko") after the faithful summary, so what was said and
  what the bot adds are never mixed. Persona applies to that section only.
- `opinion` and `roast` use the chat chain (stronger, slower); `summary` stays on the light summary model.
- **No web search** for now: facts are corrected only when the model is sure, otherwise it writes "à vérifier". A
  verification mode with search and `sources.md` is possible later (BACKLOG); search would also add latency.
- Guardrails on the teasing are prompt instructions only (arguments and behaviour, never personal traits, no insults,
  nothing in a real quarrel or on a sensitive subject). They can be misapplied: judge on real conversations and tighten
  or drop the mode if it misfires. Safety filters of the model may also refuse some outputs.
- Privacy unchanged: the same messages go to Google, on the free tier possibly reused to improve its products.

## 2026-12-19 — Newer default model; a lighter one for summaries
A chat answer took about 10 minutes. The cause is not established (timings were requested; see BACKLOG on timeouts),
but the checked pricing page shows the bot was on the *previous generation* Flash while `gemini-3.8-flash` ("most
intelligent Flash") is free and was already listed as available on the account. Decided with the developer:
- Chat chain: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`.
- `/synthese` starts with `gemini-3.5-flash-lite` (`GEMINI_SUMMARY_MODEL`), then the chat chain: a summary needs less
  intelligence and the lite model is meant for high volume and cost efficiency.
- **Not measured**: the page gives no speed figures, so neither change is proven to be faster; quality of lite
  summaries is to be judged on real conversations. Both models stay overridable from the environment.
- Gemini 4 Hydrogen and Helium are also free; not adopted (no reason yet to leave the Flash line). Gemini 4 Neon and
  Carbon are paid only. Other providers (Groq, OpenRouter, Cerebras, Mistral) were looked at through third-party
  comparisons only: Groq is the one credible alternative for speed; it would mean rewriting `gemini/`. Not done.

## 2026-12-19 — Default fallback chain cleaned up after checking Google's pages
Checked the pricing and deprecation pages. `gemini-3.5-flash` is no longer served on its own (the endpoint routes to
`gemini-3.6-flash`), `gemini-2.5-flash` was shut down on 2026-12-01 (routes to `gemini-3.5-flash-lite`) and
`gemini-2.0-flash` on 2026-06-01. As fallbacks they only repeated a failed call. New default chain:
`gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` (later preceded by `gemini-3.8-flash`, see
above); all list a free tier.
- `gemini-3.1-flash-lite` is listed to stop on 2027-05-07 at the earliest (replacement `gemini-3.5-flash-lite`): revisit
  before then (BACKLOG).
- "Free" depends on the Google project, not the model: on a billed project every call is paid (`gemini-3.6-flash`:
  0.75 / 3.75 USD per million input / output tokens until 2026-12-31, doubling on 2027-01-01).
- Free tier terms say content is used to improve Google's products. README and SPEC now say so, because `/synthese`
  sends messages of people who never talked to the bot.
- Per-model free quotas are not published in the docs (they are per project, see AI Studio) and are "not guaranteed".
  The order of the chain was the developer's choice (2026-09-08); only the dead entries were removed.

## 2026-12-19 — `/synthese`: summary of a channel since a time
Developer's request: summarise a conversation from a given time. Decided with the developer: **public answer in the
channel**, in the message when it fits, otherwise `synthese.md` attached. Recommended and applied:
- Scope: the channel or thread where the command is typed (also useful in bot threads), no new permission or intent.
- Time input as free text with a configurable zone (`TIME_ZONE`). A trailing unit letter means "ago", so `1h30` is a
  clock time; French `14h30` works. Discord has no time picker, and a parser we can test beats guessing.
- Reading backwards from the newest message and stopping at the window start: only the window is read, and when a cap
  is hit the *recent* end is kept. Cap 3000 messages; transcript cap 400 000 characters, oldest lines dropped.
- **One request, no map-reduce.** A flash model takes 3000 messages in one request; chunking would add code and
  failure modes for no real gain at this audience size. Revisit only if the cap is raised a lot.
- No web search and no persona for the summary: faster, cheaper, no drift, and the whole channel reads it.
- The model call chain moved to `gemini/models.js` so chat and summary share it; this made the fallback logic testable
  (`createGenerator`) and the SDK client lazy (no more SDK warnings before the missing-variable message).
- Privacy consequence documented in README and SPEC: channel messages go to Google.
- Not done: cooldown or role limit (QUESTIONS 1), which matters more now.

## 2026-12-19 — Sources in a separate `sources.md`, Markdown files only
Developer's request: no sources inside the message, only in a separate `.md`, and every output file in Markdown.
- `askGemini` returns `{ text, sources }`; the `**Sources :**` footer and its cap of 5 are gone. `sources.md` lists every
  deduplicated source with a short excerpt. The persona no longer asks the model to cite sources at the end.
- `reponse.txt` became `reponse.md`.
- Side benefit: the history sent back to the model no longer contains source lists (fewer tokens, no echo of old links).
- "Sources" means web-search sources. Past messages that still carry the old footer stay as they are.

## 2026-12-19 — Mentions and names in threads
**Problem**: people ping each other (`@Name`) or call each other by name, and the bot did not link either to anyone:
the model saw raw `<@123…>` ids and had no list of participants, and its own `@Name` was plain text.
**Decided** (developer's reply: keep answering every message, see QUESTIONS 1):
- History to the model: mentions resolved to names, replies marked, nicknames looked up once per answer
  (`guild.members.fetch` per distinct user, cached afterwards; any failure falls back to global name or username).
- The system instruction lists the thread's participants, and the persona tells the model to write `@Name` exactly as
  listed. The bot converts it to `<@id>`, roster members only (pure `linkMentions`, tested).
- `allowedMentions`: nothing by default on the client; per answer, exactly the users mentioned. Closes the case where a
  model or a prompt writes `@everyone` / `@here` / a role.
- **Answers that mention someone are sent as a new message and the placeholder deleted**, instead of edited. Reason:
  a mention added by an edit does not notify, as far as we know. If a live test shows edits do notify, go back to
  always editing (simpler, keeps the chronological slot).
- Not done: answering only when the bot is addressed (the developer chose to keep the current behaviour).

## 2026-12-19 — Documentation set, tests and configuration template
- Replaced the single `SPECS.md` with `README`, `CLAUDE.md` and `docs/` (BRIEF, SPEC, ARCHITECTURE, DECISIONS, QUESTIONS,
  BACKLOG). Docs are written in English; bot copy stays French. A stale mention of a removed `geminiFormat.js` was
  dropped; the file is `discordToGemini.js`.
- Added `.env.example` (placeholders only), `.nvmrc` (24), `engines.node >= 22`, a stricter `.gitignore` (`.env.*`
  except the example, whole `data/`, logs, coverage), and scripts `dev` (`node --watch`) and `test`.
- Tests use the built-in `node:test`: no new dependency, nothing to keep updated. They cover the pure modules, the
  history pagination, the thread store (restart simulated by re-importing the module) and the Tavily client (global
  `fetch` stubbed). `gemini/client.js` and the handlers are not unit-tested yet (BACKLOG).
- No linter or formatter yet. Choosing one is a dependency decision and waits for the developer's approval.
- Dependencies not upgraded: `@google/genai` 2.21.0 → 3.12.0 and `dotenv` 17 → 18 are major jumps and need their own
  change with a live test.

## 2026-09-08 — Model fallback chain
Automatic switch to the next model on 429, 503 and 404. Order chosen by the developer: `gemini-3.6-flash`,
`gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.0-flash`. 404 is
included because `gemini-2.0-flash` was not in the list of models available to the account: the chain skips it
instead of failing. Tested live with a real 429 on the main model. Both ends configurable through `GEMINI_MODEL` and
`GEMINI_FALLBACK_MODELS`.

## 2026-09-08 — Persona tightened
The personality affects vocabulary only. No filler sentences that act out the character (for example complaining about
the effort of answering): they lengthen answers and add nothing.

## 2026-09-08 — Thread created from the reply message
`/aineko` starts the thread with `message.startThread()` on the bot's `**Prompt :**` reply instead of
`channel.threads.create()`. Discord then shows the thread as a preview under the message and does not post an extra
"X started a thread" system message.

## 2026-09-08 — Code split by domain
`discord/`, `gemini/`, `tavily/`, with `index.js` reduced to assembly. Each folder ignores the internals of the
others; the only bridge between `gemini/` and `tavily/` is `webSearchTool.js`. Verified by running `gemini/client.js`
after the move.

## 2026-09-08 — Web search through function calling and Tavily
Replaced the native Google Search grounding (unavailable or not working on this account) by a declared `web_search`
function that Gemini calls when it decides to, executed against Tavily. `TAVILY_API_KEY` became a required variable.
Tested live outside Discord.
**Constraint to remember**: the model turn holding the function call must be pushed back unchanged
(`response.candidates[0].content`), otherwise the `thought_signature` is lost and the API answers 400.

## 2026-09-07 — Everything user-visible in `strings.js`
Messages, logs and command copy are centralised so wording changes never touch logic.

## 2026-09-07 — Persona "Neko"
System instruction for a lazy, deadpan cat-girl inspired by a manga character: tone and attitude kept, the literal traits
(cigarette, hygiene, spitting) excluded on purpose. Only verbal tic: "nya" / "nyaaaa" with a random number of "a".
Answers in French; instructed to search also in Japanese or Chinese when the subject likely comes from there.

## 2026-09-07 — Answers over 2000 characters
Truncate to fit one message and attach the complete text as `reponse.txt`.

## 2026-09-07 — Placeholder message instead of a typing indicator
The bot posts `⏳ …` first, which reserves its place in the thread's chronology, then edits it. Errors are always
written into the thread (never only as an ephemeral reply) so a placeholder can never stay stuck after a failure.
Shared in `answerInThread()`.

## 2026-09-07 — One queue per thread
A second message during processing waits instead of starting a concurrent Gemini call on an outdated history.

## 2026-09-07 — Merge consecutive messages of the same role
Several people writing before the bot answers produce consecutive user turns; they are merged with the nickname as
prefix because Gemini expects strict user/model alternation.

## 2026-09-07 — Full thread history, no cap
Explicit request of the developer: send the complete history (paginated, since Discord returns 100 messages at most
per call) instead of the first cap of 50. Revisit if quota, cost or latency become a problem (QUESTIONS 4).

## 2026-09-07 — Command registration per server, automatic
Commands are set on each guild at startup and when joining a new one, instead of a manual global deployment (up to 1 h
to propagate) or a single `DISCORD_GUILD_ID`. `deploy-commands` stays as an optional script and
`clear-global-commands` removes the duplicates left by the former flow.

## 2026-09-07 — Default model `gemini-3.6-flash`
`gemini-2.5-flash` is no longer offered to new accounts.

## 2026-09-07 — Error handling on every handler
`try/catch` around interactions, messages and command registration; startup validation of required variables; clean
stop on `SIGINT` / `SIGTERM`; safety net on `unhandledRejection`.

## 2026-09-07 — Stack and scope
Node.js with discord.js (confirmed). Gemini through the official SDK. Persistence in a local JSON file listing managed
threads, with SQLite as the fallback if it ever outgrows that. A thread is one conversation; nothing is shared between
threads. `/aineko` open to everyone for now (QUESTIONS 1).
