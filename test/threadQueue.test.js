import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runExclusive } from '../src/threadQueue.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('tasks with the same key run one after the other, in call order', async () => {
  const log = [];
  const slow = runExclusive('a', async () => {
    log.push('slow:start');
    await sleep(30);
    log.push('slow:end');
  });
  const fast = runExclusive('a', async () => {
    log.push('fast:start');
    log.push('fast:end');
  });
  await Promise.all([slow, fast]);
  assert.deepEqual(log, ['slow:start', 'slow:end', 'fast:start', 'fast:end']);
});

test('tasks with different keys do not wait for each other', async () => {
  const log = [];
  const slow = runExclusive('b', async () => {
    await sleep(30);
    log.push('b');
  });
  const fast = runExclusive('c', async () => {
    log.push('c');
  });
  await Promise.all([slow, fast]);
  assert.deepEqual(log, ['c', 'b']);
});

test('a failing task rejects for its caller but does not block the next one', async () => {
  const failing = runExclusive('d', async () => {
    throw new Error('boom');
  });
  const next = runExclusive('d', async () => 'ok');
  await assert.rejects(failing, /boom/);
  assert.equal(await next, 'ok');
});

test('the task result is returned to the caller', async () => {
  assert.equal(await runExclusive('e', async () => 42), 42);
});
