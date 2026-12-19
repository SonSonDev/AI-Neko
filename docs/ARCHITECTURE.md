# Architecture — AI Neko

One Node process, ES modules, no build step. Three domain folders, one assembly file.

## Code map
```
src/
├── index.js                  # assembly only: load .env, check required variables, wire handlers, login
├── strings.js                # every user-visible text, log message and command description
├── threadQueue.js            # runExclusive(key, task): serialise tasks per key
├── discordToGemini.js        # Discord messages -> Gemini `contents` (pure)
├── mentions.js               # participants, <@id> <-> @Name, allowedMentions (pure)
├── time.js                   # parseSince, time-zone formatting, TIME_ZONE (pure)
├── transcript.js             # messages -> text transcript for the summary (pure)
├── discord/
│   ├── client.js             # Client with intents and partials
│   ├── commands.js           # /aineko definition (JSON for the API)
│   ├── threadStore.js        # tracked thread ids <-> data/threads.json
│   ├── fetchSince.js         # messages of a window, paged backwards, capped
│   ├── participants.js       # looks up server nicknames for the users of a history
│   ├── replies.js            # full-history pagination, 2000-character truncation + file
│   ├── deployCommands.js     # optional global deployment script
│   ├── clearGlobalCommands.js# optional cleanup script
│   └── handlers/
│       ├── registerCommands.js # clientReady + guildCreate: per-server registration
│       ├── aineko.js           # /aineko interaction
│       ├── synthese.js         # /synthese interaction
│       ├── messageCreate.js    # follow-up messages in tracked threads
│       ├── answerInThread.js   # placeholder -> answer or error (shared by both entry points)
│       └── lifecycle.js        # error logging, SIGINT/SIGTERM
├── gemini/
│   ├── models.js             # model chain + createGenerator(generateContent, chain); SDK client created lazily
│   ├── client.js             # askGemini(contents) -> { text, sources }: tool loop over models.generate
│   ├── summarize.js          # summarizeTranscript(): summary prompt, no tools
│   ├── persona.js            # system instruction + buildSystemInstruction({ participantsNote }) (adds today's date)
│   └── webSearchTool.js      # tool declaration + execution (the only bridge to tavily/)
└── tavily/
    └── client.js             # tavilySearch(query): plain REST client
test/                          # node:test files, one per testable module
```

## Dependency rules
```
index.js ─► discord/*  ─► gemini/client.js ─► gemini/webSearchTool.js ─► tavily/client.js
              │  └──────► strings.js, threadQueue.js, discordToGemini.js
```
- `tavily/` imports nothing from the project. `gemini/` imports nothing from `discord/`.
- `discord/` reaches Gemini only through `askGemini(contents)`; `contents` is the Gemini wire format, produced by
  `discordToGemini.js`.
- `mentions.js` is pure and a leaf (duck-typed messages, no discord.js import); it is the only place that knows the
  `<@id>` syntax. `gemini/` receives the participants only as a text note, never ids.
- `strings.js` is a leaf: no imports. Handlers import copy from it instead of writing text inline.
- Module-level state exists in three places only: the Gemini SDK client and model chain (`gemini/models.js`), the thread
  id set (`threadStore.js`) and the queue map (`threadQueue.js`).
- `process.env` is read in `index.js` (check), `time.js` (`TIME_ZONE`), `gemini/models.js`, `tavily/client.js` and the two
  scripts. Model names are read at import time, which is safe only because `index.js` imports `dotenv/config` first;
  the Gemini SDK client itself is created on the first call, so importing never needs the API key.

## Flow 1 — `/aineko`
```
interactionCreate
  └─ aineko.js: check channel supports threads
       ├─ deferReply -> editReply("**Prompt :** …") -> replyMessage.startThread()
       ├─ threadStore.addThread(thread.id)
       └─ runExclusive(thread.id, answerInThread(thread, () => [prompt as user content]))
```

## Flow 2 — message in a tracked thread
```
messageCreate (not a bot, in a thread, thread tracked)
  └─ runExclusive(thread.id, answerInThread(thread, buildContents))
       buildContents = [fetchAllThreadMessages(excluding placeholder), thread.fetchStarterMessage()]
                       -> loadMemberNames -> buildParticipants -> buildGeminiContents(history, botId, participants, { starter })
                       returns { contents, participants }
       (the starter message is not in the thread's own messages; buildStarterTurns puts it first)
```

## Shared tail — `answerInThread(thread, buildContents)`
1. Send the placeholder (reserves the chronological slot).
2. `{ contents, participants } = await buildContents(placeholder)`.
3. `answer = await askGemini(contents, { participantsNote })` (note = `describeParticipants(participants)`; opaque text for `gemini/`).
4. `linkMentions(answer, participants)` -> text with real `<@id>` + the ids; `allowedMentions` = those ids only.
5. No mention: edit the placeholder with `buildReplyPayload`. Mention: send a new message, then delete the placeholder.
6. On any error: log, edit the placeholder with the error text (or send it when the placeholder never existed).

## Flow 3 — `/synthese`
```
interactionCreate (synthese)
  └─ synthese.js: channel readable? -> parseSince (ephemeral error if not) -> deferReply
       fetchMessagesSince(channel, since)            # backwards pages, stops at the window start, cap 3000
       loadMemberNames -> buildParticipants -> buildTranscript   # pure text, oldest lines dropped over 400k chars
       summarizeTranscript(text, meta)               # one Gemini call, no tools
       editReply(buildReplyPayload(header + summary, { fileName: 'synthese.md' }))
       reply.startThread(...) + threadStore.addThread   # follow-ups then go through Flow 2 (not when typed in a thread)
```

## `askGemini(contents)` loop
```
generate(contents)                      # models.js: tries the chain in order on 429/503/404
repeat up to 4 times:
    no functionCalls -> stop
    push response.candidates[0].content unchanged
    run web_search for each call (Tavily), collect sources, push functionResponses as a user turn
    generate(contents)
return { text: response.text, sources }   # deduplicated by URL; the caller attaches them as sources.md
```

## Concurrency model
Node is single-threaded; the only race is two answers for one thread. `runExclusive` chains promises per thread id, so
the second message waits and then reads a history that includes the first answer. The map keeps one settled promise per
thread for the life of the process (a small, bounded leak: one entry per thread seen).

## Persistence
`data/threads.json`, a JSON array of ids, rewritten in full on each addition. Path resolved from `process.cwd()` at
import time. No locking and no atomic rename (see BACKLOG).

## Extension points
- **New slash command**: add its copy to `strings.js`, its definition in `discord/commands.js`, a handler in
  `discord/handlers/`, attach it in `index.js`. Registration picks it up automatically.
- **New command that reads a channel**: reuse `fetchMessagesSince`, `buildParticipants`, `buildTranscript`; only the
  prompt (`gemini/summarize.js` style) and the handler are new.
- **New tool for Gemini**: add a declaration and an executor next to `webSearchTool.js`, extend the tool list and the
  dispatch in `gemini/client.js` (today the loop assumes the only tool is `web_search`).
- **Another model provider**: replace `gemini/` behind the same `askGemini(contents)` shape; `discord/` does not change
  except for the format produced by `discordToGemini.js`.
- **Another store**: replace `threadStore.js` keeping `addThread` and `isTrackedThread`.
