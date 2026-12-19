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

test('sends the query with a Bearer key, the default cap and the publication date request', async () => {
  stubFetch(
    new Response(
      JSON.stringify({
        results: [
          {
            title: 'T',
            url: 'https://example.com/a',
            content: 'C',
            score: 0.9,
            raw_content: null,
            published_date: 'Tue, 11 Mar 2025 17:00:00 GMT',
          },
        ],
      }),
    ),
  );
  const results = await tavilySearch('cats');
  assert.equal(lastRequest.url, 'https://api.tavily.com/search');
  assert.equal(lastRequest.init.method, 'POST');
  assert.equal(lastRequest.init.headers.Authorization, 'Bearer test-key');
  assert.deepEqual(lastRequest.body, { query: 'cats', max_results: 6, include_published_date: true });
  assert.ok(!('api_key' in lastRequest.body));
  assert.deepEqual(results, [
    { title: 'T', url: 'https://example.com/a', content: 'C', published_date: 'Tue, 11 Mar 2025 17:00:00 GMT' },
  ]);
});

test('a result without a date has published_date null', async () => {
  stubFetch(new Response(JSON.stringify({ results: [{ title: 'T', url: 'https://example.com', content: 'C' }] })));
  assert.equal((await tavilySearch('cats'))[0].published_date, null);
});

test('news and a time range are sent only when asked, and an unknown range is dropped', async () => {
  stubFetch(new Response(JSON.stringify({ results: [] })));
  await tavilySearch('cats', { news: true, timeRange: 'month' });
  assert.equal(lastRequest.body.topic, 'news');
  assert.equal(lastRequest.body.time_range, 'month');
  stubFetch(new Response(JSON.stringify({ results: [] })));
  await tavilySearch('cats', { timeRange: 'decade' });
  assert.ok(!('topic' in lastRequest.body));
  assert.ok(!('time_range' in lastRequest.body));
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
