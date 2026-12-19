import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchMessagesSince, snowflakeAt } from '../src/discord/fetchSince.js';

const T0 = Date.parse('2026-12-19T10:00:00Z');

// `total` messages, one per second from T0, with ids that really encode their creation time.
function fakeChannel(total) {
  const all = Array.from({ length: total }, (_, i) => ({ id: snowflakeAt(T0 + i * 1000), n: i }));
  const calls = [];
  return {
    calls,
    all,
    messages: {
      async fetch({ limit, before }) {
        calls.push({ limit, before });
        const older = before ? all.filter((m) => BigInt(m.id) < BigInt(before)) : all;
        return new Map(
          older
            .slice(-limit)
            .reverse()
            .map((m) => [m.id, m]),
        );
      },
    },
  };
}

test('snowflakeAt encodes the time on top of the Discord epoch', () => {
  assert.equal(snowflakeAt(1420070400000), '0');
  assert.equal(snowflakeAt(1420070400001), '4194304');
});

test('returns only the window, oldest first, reading as few pages as needed', async () => {
  const channel = fakeChannel(250);
  const since = new Date(T0 + 119 * 1000 + 500); // after message 119, so 120..249 remain
  const { messages, truncated } = await fetchMessagesSince(channel, since);
  assert.equal(truncated, false);
  assert.equal(messages.length, 130);
  assert.equal(messages[0].n, 120);
  assert.equal(messages.at(-1).n, 249);
  assert.equal(channel.calls.length, 2);
});

test('a window that starts before the channel returns everything', async () => {
  const channel = fakeChannel(40);
  const { messages, truncated } = await fetchMessagesSince(channel, new Date(T0 - 3_600_000));
  assert.equal(messages.length, 40);
  assert.equal(truncated, false);
  assert.equal(channel.calls.length, 1);
});

test('an empty window and an empty channel return nothing', async () => {
  const channel = fakeChannel(10);
  assert.deepEqual(await fetchMessagesSince(channel, new Date(T0 + 3_600_000)), { messages: [], truncated: false });
  assert.deepEqual(await fetchMessagesSince(fakeChannel(0), new Date(T0)), { messages: [], truncated: false });
});

test('over the cap, keeps the newest messages and says the window is truncated', async () => {
  const channel = fakeChannel(250);
  const { messages, truncated } = await fetchMessagesSince(channel, new Date(T0 - 1000), { maxMessages: 150 });
  assert.equal(truncated, true);
  assert.equal(messages.length, 150);
  assert.equal(messages[0].n, 100);
  assert.equal(messages.at(-1).n, 249);
});

test('exactly the cap is not a truncation', async () => {
  const channel = fakeChannel(100);
  const { messages, truncated } = await fetchMessagesSince(channel, new Date(T0 - 1000), { maxMessages: 100 });
  assert.equal(messages.length, 100);
  assert.equal(truncated, false);
});
