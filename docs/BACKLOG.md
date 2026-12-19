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
- **Verify live that an edit with a mention does not notify**, then keep or drop the send-and-delete path in
  `answerInThread`. Also check that the `members.fetch` lookups behave on a large server (one request per distinct
  author, no `GuildMembers` intent used).
- **Name the person who started the thread.** The first history message is the bot's `**Prompt :** …` echo, so the
  model does not know who asked. Prefix the prompt turn with the name, or exclude the echo and start from the prompt.
- **No unit test for `answerInThread`** (edit vs send-and-delete, `allowedMentions`). Needs `askGemini` injectable, same
  refactor as `gemini/client.js`.
- **Unit-test `gemini/client.js`.** The model chain, the tool loop and the sources footer are the heart of the bot and
  have no regression test. Make the SDK injectable (pass `ai` or `generate` into a factory) and test: 429 → next model,
  404 → next model, 400 → no fallback, tool round limit, source deduplication and cap.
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
- **Linter and formatter.** Pick one (for example Biome or ESLint + Prettier), log the choice in DECISIONS, add the
  script and run it before each commit.
- **English code comments** ❓. Translate the comments only; copy stays French.
- **Major upgrades.** `@google/genai` 2.x → 3.x and `dotenv` 17 → 18, each as its own change with a live test. Run
  `npm outdated` at each session that touches dependencies.
- **Structured logs.** One line per event with the thread id and a level; keeps logs usable when the bot grows.
- **Noisy startup without configuration.** `gemini/client.js` builds the SDK client at import time, before `index.js`
  checks the variables, so a missing key first prints two SDK warnings, then the bot's own message. Build the client
  lazily on first use, or run the check before the other imports. Seen on 2026-12-19.
- **Generic tool dispatch.** `gemini/client.js` hard-codes `executeWebSearch`; route by `call.name` before adding a
  second tool.
- **Multimodal input.** Send Discord image attachments to Gemini (the API supports it).
- **Custom server emojis** in answers.
- **Health signal.** A heartbeat log line every N minutes so a hung process is noticeable.
- **Integration smoke test.** A script that runs `askGemini` with a trivial prompt against real keys, for use after
  upgrades (kept out of `npm test`).
