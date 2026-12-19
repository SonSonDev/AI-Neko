import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReplyPayload, buildSourcesMarkdown, fetchAllThreadMessages } from '../src/discord/replies.js';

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
  assert.equal(payload.files[0].name, 'reponse.md');
  assert.equal(payload.files[0].attachment.toString('utf8'), text);
});

test('buildReplyPayload can attach a different full text than the message text', () => {
  const payload = buildReplyPayload('c'.repeat(3000), { fullText: 'full @Alice text' });
  assert.equal(payload.files[0].attachment.toString('utf8'), 'full @Alice text');
});

test('buildReplyPayload puts sources in sources.md only, never in the message', () => {
  const payload = buildReplyPayload('short answer', {
    sources: [{ title: 'Page [one]', url: 'https://example.com/a', content: 'An  excerpt\nof the page' }],
  });
  assert.equal(payload.content, 'short answer');
  assert.equal(payload.files.length, 1);
  assert.equal(payload.files[0].name, 'sources.md');
  assert.equal(
    payload.files[0].attachment.toString('utf8'),
    '# Sources\n\n1. [Page one](https://example.com/a)\n   > An excerpt of the page\n',
  );
});

test('buildReplyPayload attaches both reponse.md and sources.md for a long answer with sources', () => {
  const payload = buildReplyPayload('d'.repeat(3000), { sources: [{ title: 'T', url: 'https://example.com' }] });
  assert.deepEqual(
    payload.files.map((f) => f.name),
    ['reponse.md', 'sources.md'],
  );
  assert.ok(!payload.content.includes('example.com'));
});

test('buildSourcesMarkdown shortens a long excerpt and falls back to the url as title', () => {
  const md = buildSourcesMarkdown([{ title: '', url: 'https://example.com/x', content: 'z'.repeat(500) }]);
  assert.ok(md.includes('[https://example.com/x](https://example.com/x)'));
  assert.ok(md.includes(`${'z'.repeat(299)}…`));
  assert.ok(!md.includes('z'.repeat(300)));
});

test('buildSourcesMarkdown shows the publication date as YYYY-MM-DD, as received when unreadable, and nothing when absent', () => {
  const md = buildSourcesMarkdown([
    { title: 'A', url: 'https://example.com/a', published_date: 'Tue, 11 Mar 2025 17:00:00 GMT' },
    { title: 'B', url: 'https://example.com/b', published_date: 'last spring' },
    { title: 'C', url: 'https://example.com/c', published_date: null },
  ]);
  assert.ok(md.includes('1. [A](https://example.com/a) — 2025-03-11'));
  assert.ok(md.includes('2. [B](https://example.com/b) — last spring'));
  assert.ok(md.includes('3. [C](https://example.com/c)\n') || md.trimEnd().endsWith('3. [C](https://example.com/c)'));
});
