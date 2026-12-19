import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeminiContents } from '../src/discordToGemini.js';

const BOT_ID = 'bot-1';

function msg({ id = 'u1', username = 'alice', displayName, content, system = false }) {
  return {
    system,
    content,
    author: { id, username },
    member: displayName ? { displayName } : null,
  };
}

test('maps the bot to the model role and everyone else to the user role', () => {
  const contents = buildGeminiContents(
    [msg({ content: 'hello' }), msg({ id: BOT_ID, username: 'neko', content: 'hi' })],
    BOT_ID,
  );
  assert.deepEqual(contents, [
    { role: 'user', parts: [{ text: 'alice: hello' }] },
    { role: 'model', parts: [{ text: 'hi' }] },
  ]);
});

test('prefixes user messages with the server nickname when there is one', () => {
  const contents = buildGeminiContents([msg({ displayName: 'Alice Nick', content: 'yo' })], BOT_ID);
  assert.equal(contents[0].parts[0].text, 'Alice Nick: yo');
});

test('never prefixes the bot messages', () => {
  const contents = buildGeminiContents([msg({ id: BOT_ID, content: 'answer' })], BOT_ID);
  assert.equal(contents[0].parts[0].text, 'answer');
});

test('merges consecutive messages of the same role to keep strict alternation', () => {
  const contents = buildGeminiContents(
    [
      msg({ content: 'one' }),
      msg({ id: 'u2', username: 'bob', content: 'two' }),
      msg({ id: BOT_ID, content: 'reply' }),
      msg({ content: 'three' }),
    ],
    BOT_ID,
  );
  assert.equal(contents.length, 3);
  assert.deepEqual(
    contents.map((c) => c.role),
    ['user', 'model', 'user'],
  );
  assert.equal(contents[0].parts[0].text, 'alice: one\nbob: two');
});

test('skips system messages and messages without text', () => {
  const contents = buildGeminiContents(
    [
      msg({ content: 'started a thread', system: true }),
      msg({ content: '   ' }),
      msg({ content: '' }),
      msg({ content: 'real' }),
    ],
    BOT_ID,
  );
  assert.deepEqual(contents, [{ role: 'user', parts: [{ text: 'alice: real' }] }]);
});

test('returns an empty list for an empty history', () => {
  assert.deepEqual(buildGeminiContents([], BOT_ID), []);
});
