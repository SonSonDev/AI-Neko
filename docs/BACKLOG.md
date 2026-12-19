# Backlog

Known weaknesses and improvements, found by reading the code on 2026-12-19 unless noted. Nothing here is done.
Priority: **P1** can lose data or break the bot, **P2** hurts reliability or cost, **P3** comfort and upkeep.
Items marked ❓ wait for an answer in `QUESTIONS.md`.

## P1 — Robustness
- **Long prompt breaks `/aineko`** ❓. A prompt over about 1980 characters makes the echo message exceed 2000 and the
  command fails with the generic error. Add `setMaxLength` on the option, or shorten the echo. Add a test on the
  message builder.
- **Atomic, race-free store writes.** `threadStore.persist()` rewrites the file in place; a crash during the write
  corrupts it and the next start throws on `JSON.parse`, so the bot cannot boot. Write to a temporary file then rename,
  serialise writes, and on a corrupt file keep a `.bak` and start empty with a loud log instead of crashing.
- **Configurable data directory.** The path comes from `process.cwd()`. Add `DATA_DIR` (absolute path, created if
  missing) so that updates and service managers cannot move the data. Document it in `.env.example`.

## P2 — Reliability and cost
- **No time limit on external calls.** Neither the Gemini SDK call nor the Tavily `fetch` has a timeout, and a search can
  chain up to 4 rounds. A hung call blocks the thread's queue for as long as it hangs (a 10-minute answer was seen).
  Add a timeout per model attempt (then move to the next model), a timeout on Tavily, and a clear message in the
  thread. First read the per-step timings now logged to see which call it was.
- **Verify live that an edit with a mention does not notify**, then keep or drop the send-and-delete path in
  `answerInThread`. Also check that the `members.fetch` lookups behave on a large server (one request per distinct
  author, no `GuildMembers` intent used).
- **Check live that the thread starter reaches the model.** `fetchStarterMessage` and the system-message behaviour were
  read in discord.js, not run against Discord: verify on a real `/aineko` and `/synthese` thread that a follow-up
  question knows the original prompt or summary.
- **No unit test for `answerInThread`** (edit vs send-and-delete, `allowedMentions`). Needs `askGemini` injectable, same
  refactor as `gemini/client.js`.
- **Unit-test the tool loop of `gemini/client.js`.** The model chain is tested (`createGenerator`); the loop around it
  (tool rounds limit, source deduplication, the unchanged model turn pushed back) is not. Make `generate` and
  `executeWebSearch` injectable.
- **Run `/synthese` and the mentions flow on a real server**, then adjust the summary prompt on real conversations.
  Check how long a 3000-message window takes (pagination, nickname lookups, the Gemini call) and whether the cap and
  the 400 000-character budget are right.
- **Judge the `opinion` and `roast` modes on real conversations.** Check that the opinion stays separate and short,
  that "à vérifier" is used when unsure, that the teasing never targets people, and that nothing is posted in a heated
  discussion. Tighten the prompt or remove `roast` if it misfires.
- **Verification mode** (`/synthese … mode:verifier`): web search through the tool loop to back or correct claims, with
  `sources.md`. Slower and costlier; only if `opinion` is often wrong on facts.
- **Cooldown on `/synthese`** ❓. It is the most expensive call of the bot.
- **Summaries of very long windows.** Above the cap only the newest part is covered. A two-step summary (per slice, then
  merged) would cover everything, at higher cost and complexity. Only if the cap is hit in practice.
- **Attachments in `/synthese`.** Only file names are listed; images could be passed to the model (multimodal), which
  also helps normal chat.
- **Check live that searches are fresh enough.** `recent`, `news` and `published_date` are implemented from Tavily's
  documentation, not run against Tavily (no key on the dev machine). On real news questions (a game update, a recent
  event) check which parameters the model picks and whether results are recent. If undated old pages still slip in,
  use `filter_by_published_date` when `recent` is set (it drops undated results, at the risk of returning nothing),
  or `include_domains` (forums) for opinion questions.
- **Tool-round exhaustion returns an empty answer.** After 4 rounds with calls still pending the answer is empty.
  Either force a final answer without tools or return a clear message.
- **Rate limiting.** Per-user cooldown and/or allowlist for `/aineko` and for thread messages ❓.
- **Stuck placeholder after a restart.** On shutdown, edit in-flight placeholders, or on the next message ignore
  placeholders in the history (they currently enter it as model turns).
- **Retry with backoff** on transient Tavily and Gemini network errors (today only the model chain on 429/503/404).
- **History growth** ❓. Add `HISTORY_MAX_MESSAGES` or a summary step if long threads become slow or expensive.
- **Archived, locked or deleted threads** ❓. Skip archived or locked ones; prune dead ids from the store.
- **Tavily authentication.** The key is sent in the JSON body. Check the current Tavily documentation for the preferred
  header form and move to it if recommended.

## P3 — Maintenance and evolution
- **Model ids expire.** `gemini-3.1-flash-lite` is announced to stop on 2027-05-07 at the earliest. Re-check the
  deprecation and pricing pages at each dependency review and before that date; consider logging a warning when a model
  of the chain answers 404 so a retired id is noticed instead of silently skipped.
- **Linter and formatter.** Pick one (for example Biome or ESLint + Prettier), log the choice in DECISIONS, add the
  script and run it before each commit.
- **English code comments** ❓. Translate the comments only; copy stays French.
- **Major upgrades.** `@google/genai` 2.x → 3.x and `dotenv` 17 → 18, each as its own change with a live test. Run
  `npm outdated` at each session that touches dependencies.
- **Structured logs.** One line per event with the thread id and a level; keeps logs usable when the bot grows.
- **Generic tool dispatch.** `gemini/client.js` hard-codes `executeWebSearch`; route by `call.name` before adding a
  second tool.
- **Multimodal input.** Send Discord image attachments to Gemini (the API supports it).
- **Custom server emojis** in answers.
- **Health signal.** A heartbeat log line every N minutes so a hung process is noticeable.
- **Integration smoke test.** A script that runs `askGemini` with a trivial prompt against real keys, for use after
  upgrades (kept out of `npm test`).
