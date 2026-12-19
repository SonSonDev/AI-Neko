# Open questions

Doubtful behaviours that wait for an answer from the developer. Move an answered question to `DECISIONS.md`.

## 1. Who may use `/aineko`?
Today everyone on every server where the bot is present, with no cooldown. Each call costs Gemini quota and possibly
Tavily searches. Options: keep open, add a role allowlist, add a per-user cooldown, or both. `/synthese` makes this more pressing: one
call on a busy channel sends up to ~100 000 tokens.

## 2. What to do with a prompt that is too long?
`/aineko` fails when the prompt is over about 1980 characters (the echoed `**Prompt :** …` message passes 2000).
Options: limit the option (`max_length`) so Discord refuses it upfront, or echo a shortened prompt and send the full
one to Gemini.

## 3. What happens to a thread that was deleted or archived?
Ids stay in `threads.json` forever. A message in an archived thread reopens it and gets an answer. Should archived or
locked threads be ignored, and should dead ids be pruned?

## 4. Should the full history keep being sent?
Decided on 2026-09-07 for quality, with a note that a configurable cap may be needed. Is there a thread length at which
the developer wants a warning, a summary step, or a cap?

## 5. Code comments are in French
The convention is English for code and comments. The code comments are in French. The user-facing copy in
`strings.js` stays French on purpose. Translate the comments only? Not done yet to avoid noise in the history.
