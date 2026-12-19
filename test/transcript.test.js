import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParticipants } from '../src/mentions.js';
import { buildTranscript } from '../src/transcript.js';

const PARIS = 'Europe/Paris';
const participants = createParticipants([
  { id: '1', name: 'Alice', username: 'alice_01' },
  { id: '2', name: 'Bobby', username: 'bob_02' },
]);

let seq = 0;
function msg({ author = '1', content = '', at, files = [], system = false, repliedUser = null, users = [] }) {
  seq++;
  return {
    id: String(seq),
    system,
    content,
    createdTimestamp: Date.parse(at),
    author: { id: author, username: `u${author}` },
    attachments: new Map(files.map((name, i) => [String(i), { name }])),
    mentions: { users: new Map(users.map((u) => [u.id, u])), repliedUser },
  };
}

test('one line per message with the time in the zone, and a header per day', () => {
  const t = buildTranscript(
    [
      msg({ at: '2026-12-19T13:32:00Z', content: 'salut' }),
      msg({ author: '2', at: '2026-12-19T13:33:00Z', content: 'coucou' }),
      msg({ at: '2026-12-19T23:30:00Z', content: 'déjà minuit' }),
    ],
    participants,
    { timeZone: PARIS },
  );
  assert.equal(
    t.text,
    ['--- 2026-12-19 ---', '[14:32] Alice: salut', '[14:33] Bobby: coucou', '--- 2026-12-20 ---', '[00:30] Alice: déjà minuit'].join(
      '\n',
    ),
  );
  assert.equal(t.lineCount, 3);
  assert.equal(t.droppedCount, 0);
  assert.equal(t.firstAt, Date.parse('2026-12-19T13:32:00Z'));
  assert.equal(t.lastAt, Date.parse('2026-12-19T23:30:00Z'));
});

test('resolves mentions, marks replies and lists attachments', () => {
  const bob = { id: '2', username: 'bob_02', globalName: null };
  const t = buildTranscript(
    [
      msg({ at: '2026-12-19T13:00:00Z', content: 'vu <@2> ?', users: [bob] }),
      msg({ author: '2', at: '2026-12-19T13:01:00Z', content: 'oui', repliedUser: { id: '1', username: 'alice_01' } }),
      msg({ at: '2026-12-19T13:02:00Z', files: ['photo.png', 'doc.pdf'] }),
    ],
    participants,
    { timeZone: PARIS },
  );
  assert.deepEqual(t.text.split('\n').slice(1), [
    '[14:00] Alice: vu @Bobby ?',
    '[14:01] Bobby (en réponse à Alice): oui',
    '[14:02] Alice: [pièces jointes : photo.png, doc.pdf]',
  ]);
});

test('skips system messages and messages with neither text nor attachment', () => {
  const t = buildTranscript(
    [
      msg({ at: '2026-12-19T13:00:00Z', content: 'started a thread', system: true }),
      msg({ at: '2026-12-19T13:01:00Z', content: '   ' }),
      msg({ at: '2026-12-19T13:02:00Z', content: 'kept' }),
    ],
    participants,
    { timeZone: PARIS },
  );
  assert.equal(t.lineCount, 1);
  assert.ok(t.text.endsWith('[14:02] Alice: kept'));
});

test('over the size budget, drops the oldest lines and counts them', () => {
  const messages = ['a', 'b', 'c', 'd'].map((c, i) =>
    msg({ at: `2026-12-19T13:0${i}:00Z`, content: c.repeat(50) }),
  );
  const t = buildTranscript(messages, participants, { timeZone: PARIS, maxChars: 150 });
  assert.equal(t.droppedCount, 2);
  assert.equal(t.lineCount, 2);
  assert.ok(!t.text.includes('a'.repeat(50)));
  assert.ok(t.text.includes('d'.repeat(50)));
  assert.equal(t.firstAt, Date.parse('2026-12-19T13:02:00Z'));
});

test('always keeps at least the newest line, and handles an empty input', () => {
  const t = buildTranscript([msg({ at: '2026-12-19T13:00:00Z', content: 'x'.repeat(500) })], participants, {
    timeZone: PARIS,
    maxChars: 10,
  });
  assert.equal(t.lineCount, 1);
  assert.deepEqual(buildTranscript([], participants, { timeZone: PARIS }), {
    text: '',
    lineCount: 0,
    droppedCount: 0,
    firstAt: null,
    lastAt: null,
  });
});
