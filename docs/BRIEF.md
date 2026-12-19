# Brief — AI Neko

## Goal
Let a Discord community talk to Gemini without leaving Discord, with one conversation per thread, a recognisable
personality, and answers backed by web search when facts matter.

## Audience and scale
- A few Discord servers of friends, a handful of people talking at a time. Not a public bot.
- One developer, one running instance, no team. Maintenance effort must stay low.

## Why this shape
- **Thread per conversation**: keeps the channel clean, gives each conversation its own context, and lets several
  people join the same discussion.
- **Context from Discord itself**: the thread *is* the conversation history. The bot keeps no copy of messages, so there
  is no database to back up. Messages do leave Discord for Google (Gemini) when the bot answers or when `/synthese`
  summarises a channel, which is why the README tells members about it.
- **Persona**: the personality changes vocabulary only; answers stay as direct and accurate as a neutral assistant's.
- **Web search as a tool**: the model decides when it needs it, so simple chat stays fast and cheap.

## Constraints
- Single process, Node.js, no build step, very few dependencies.
- Costs: Gemini calls and Tavily searches are paid or quota-limited. Anything that multiplies calls needs a reason.
- Discord limits: 2000 characters per message, 100 messages per history page, thread names up to 100 characters,
  command descriptions up to 100 characters.
- Secrets only in the environment. No message text stored by the bot.
- Persistence is a small JSON file; moving to SQLite only if that file becomes a real limit.

## Out of scope for now
Sending Discord attachments (images, files) to Gemini (file names appear in summaries, content is
not read); custom server emojis in answers; per-role permissions on `/aineko` and `/synthese`; a web dashboard; running several instances. See `BACKLOG.md` for the ones that may come back.

## Success looks like
- `/aineko` answers within seconds and the thread keeps working after a restart.
- A failure (quota, overload, network) is explained in the thread, never silent and never a stuck placeholder.
- A newcomer can configure and run the bot from `README.md` and `.env.example` alone.
