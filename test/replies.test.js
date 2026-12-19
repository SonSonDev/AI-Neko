import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReplyPayload, fetchAllThreadMessages } from '../src/discord/replies.js';

// Minimal stand-in for a discord.js Collection: ordered, newest first like the real API.
class FakeBatch extends Map {
  last() {
    return [...this.values()].at(-1);
  }
}

// A channel holding `total` messages with ids 1..total (1 is the oldest). The API returns newest first.
function fakeChannel(total) {
  const calls = [];
  return {
    calls,
    messages: {
      async fetch({ limit, before }) {
        calls.push({ limit, before });
        const newestId = before ? Number(before) - 1 : total;
        const batch = new FakeBatch();
        for (let id = newestId; id >= 1 && batch.size < limit; id--) {
          batch.set(String(id), { id: String(id) });
        }
        return batch;
      },
    },
  };
}

test('fetchAllThreadMessages pages through the whole history, oldest first', async () => {
  const channel = fakeChannel(250);
  const all = await fetchAllThreadMessages(channel);
  assert.equal(all.length, 250);
  assert.equal(all[0].id, '1');
  assert.equal(all.at(-1).id, '250');
  assert.equal(channel.calls.length, 3);
  assert.ok(channel.calls.every((c) => c.limit === 100));
});

test('fetchAllThreadMessages stops without an extra call on a short page', async () => {
  const channel = fakeChannel(40);
  await fetchAllThreadMessages(channel);
  assert.equal(channel.calls.length, 1);
});

test('fetchAllThreadMessages handles an empty thread', async () => {
  assert.deepEqual(await fetchAllThreadMessages(fakeChannel(0)), []);
});

test('fetchAllThreadMessages can leave one message out (the placeholder)', async () => {
  const all = await fetchAllThreadMessages(fakeChannel(5), { excludeId: '3' });
  assert.deepEqual(
    all.map((m) => m.id),
    ['1', '2', '4', '5'],
  );
});

test('buildReplyPayload keeps a short answer untouched, without a file', () => {
  assert.deepEqual(buildReplyPayload('short'), { content: 'short', files: [] });
});

test('buildReplyPayload accepts exactly 2000 characters', () => {
  const text = 'a'.repeat(2000);
  const payload = buildReplyPayload(text);
  assert.equal(payload.content, text);
  assert.equal(payload.files.length, 0);
});

test('buildReplyPayload truncates under 2000 characters and attaches the full text', () => {
  const text = 'b'.repeat(5000);
  const payload = buildReplyPayload(text);
  assert.ok(payload.content.length <= 2000);
  assert.ok(payload.content.endsWith('…'));
  assert.equal(payload.files.length, 1);
  assert.equal(payload.files[0].name, 'reponse.txt');
  assert.equal(payload.files[0].attachment.toString('utf8'), text);
});

test('buildReplyPayload can attach a different full text than the message text', () => {
  const payload = buildReplyPayload('c'.repeat(3000), { fullText: 'full @Alice text' });
  assert.equal(payload.files[0].attachment.toString('utf8'), 'full @Alice text');
});
