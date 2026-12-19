import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModelChain, createGenerator, isRetryableError } from '../src/gemini/models.js';

const apiError = (status) => Object.assign(new Error(`HTTP ${status}`), { status });

// Fake SDK: each model id maps to a result or an error to throw.
function fakeSdk(outcomes) {
  const calls = [];
  const generateContent = async (params) => {
    calls.push(params.model);
    const outcome = outcomes[params.model];
    if (outcome instanceof Error) throw outcome;
    return outcome;
  };
  return { calls, generateContent };
}

test('buildModelChain puts the main model first, trims, and drops blanks and the repeated main model', () => {
  assert.deepEqual(buildModelChain('m1', ' m2, m1 ,, m3 '), ['m1', 'm2', 'm3']);
  assert.deepEqual(buildModelChain('m1', ''), ['m1']);
});

test('isRetryableError is true for 429, 503 and 404 only', () => {
  for (const status of [429, 503, 404]) assert.equal(isRetryableError(apiError(status)), true);
  for (const status of [400, 401, 500]) assert.equal(isRetryableError(apiError(status)), false);
  assert.equal(isRetryableError(new Error('network')), false);
  assert.equal(isRetryableError(undefined), false);
});

test('the first model that answers wins, and it receives the contents and config', async () => {
  const seen = [];
  const generate = createGenerator(async (params) => {
    seen.push(params);
    return { text: 'one' };
  }, ['m1', 'm2'], () => {});
  assert.deepEqual(await generate(['c'], { k: 1 }), { text: 'one' });
  assert.deepEqual(seen, [{ model: 'm1', contents: ['c'], config: { k: 1 } }]);
});

test('falls through to the next model on 429, 503 and 404', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const sdk = fakeSdk({ m1: apiError(429), m2: apiError(503), m3: apiError(404), m4: { text: 'four' } });
  const generate = createGenerator(sdk.generateContent, ['m1', 'm2', 'm3', 'm4', 'm5'], () => {});
  assert.deepEqual(await generate([], {}), { text: 'four' });
  assert.deepEqual(sdk.calls, ['m1', 'm2', 'm3', 'm4']);
});

test('a non-retryable error stops the chain immediately', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const sdk = fakeSdk({ m1: apiError(400), m2: { text: 'never' } });
  const generate = createGenerator(sdk.generateContent, ['m1', 'm2'], () => {});
  await assert.rejects(generate([], {}), /HTTP 400/);
  assert.deepEqual(sdk.calls, ['m1']);
});

test('when every model fails, the last error is thrown', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const sdk = fakeSdk({ m1: apiError(429), m2: apiError(503) });
  const generate = createGenerator(sdk.generateContent, ['m1', 'm2'], () => {});
  await assert.rejects(generate([], {}), /HTTP 503/);
});
