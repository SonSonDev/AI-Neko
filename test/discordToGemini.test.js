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

// --- mentions and names ---

const mentionsOf = ({ users = [], repliedUser = null } = {}) => ({
  users: new Map(users.map((u) => [u.id, u])),
  roles: new Map(),
  channels: new Map(),
  repliedUser,
});

test('replaces <@id> mentions with the participant name', () => {
  const m = {
    ...msg({ content: 'tu en penses quoi <@2> ?' }),
    mentions: mentionsOf({ users: [{ id: '2', username: 'bob_02', globalName: null }] }),
  };
  const participants = { names: new Map([['2', 'Bobby']]) };
  assert.equal(buildGeminiContents([m], BOT_ID, participants)[0].parts[0].text, 'alice: tu en penses quoi @Bobby ?');
});

test('uses the participant name as the author prefix', () => {
  const participants = { names: new Map([['u1', 'Alice Nick']]) };
  assert.equal(buildGeminiContents([msg({ content: 'yo' })], BOT_ID, participants)[0].parts[0].text, 'Alice Nick: yo');
});

test('marks a reply with the author it answers to', () => {
  const m = {
    ...msg({ content: 'd accord' }),
    mentions: mentionsOf({ repliedUser: { id: '2', username: 'bob_02', globalName: null } }),
  };
  const participants = { names: new Map([['2', 'Bobby']]) };
  assert.equal(buildGeminiContents([m], BOT_ID, participants)[0].parts[0].text, 'alice (en réponse à Bobby): d accord');
});

test('also resolves mentions inside the bot own messages, without any prefix', () => {
  const m = {
    ...msg({ id: BOT_ID, content: 'oui <@2>' }),
    mentions: mentionsOf({ users: [{ id: '2', username: 'bob_02', globalName: null }] }),
  };
  const participants = { names: new Map([['2', 'Bobby']]) };
  assert.equal(buildGeminiContents([m], BOT_ID, participants)[0].parts[0].text, 'oui @Bobby');
});
