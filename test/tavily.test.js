import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { tavilySearch } from '../src/tavily/client.js';

const realFetch = globalThis.fetch;
let lastRequest;

function stubFetch(response) {
  globalThis.fetch = async (url, init) => {
    lastRequest = { url, init, body: JSON.parse(init.body) };
    return response;
  };
}

beforeEach(() => {
  lastRequest = undefined;
  process.env.TAVILY_API_KEY = 'test-key';
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test('sends the query with the key and the default result cap, and keeps title, url and content', async () => {
  stubFetch(
    new Response(
      JSON.stringify({
        results: [{ title: 'T', url: 'https://example.com/a', content: 'C', score: 0.9, raw_content: null }],
      }),
    ),
  );
  const results = await tavilySearch('cats');
  assert.equal(lastRequest.url, 'https://api.tavily.com/search');
  assert.equal(lastRequest.init.method, 'POST');
  assert.deepEqual(lastRequest.body, { api_key: 'test-key', query: 'cats', max_results: 3 });
  assert.deepEqual(results, [{ title: 'T', url: 'https://example.com/a', content: 'C' }]);
});

test('honours a custom result cap', async () => {
  stubFetch(new Response(JSON.stringify({ results: [] })));
  await tavilySearch('cats', { maxResults: 7 });
  assert.equal(lastRequest.body.max_results, 7);
});

test('returns an empty list when the response has no results field', async () => {
  stubFetch(new Response(JSON.stringify({})));
  assert.deepEqual(await tavilySearch('cats'), []);
});

test('throws with the status and body on an HTTP error', async () => {
  stubFetch(new Response('quota exceeded', { status: 429 }));
  await assert.rejects(tavilySearch('cats'), /Tavily API error 429: quota exceeded/);
});
