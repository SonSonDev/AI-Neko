import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeWebSearch, webSearchTool } from '../src/gemini/webSearchTool.js';

const realFetch = globalThis.fetch;
let body;

beforeEach(() => {
  body = undefined;
  process.env.TAVILY_API_KEY = 'test-key';
  globalThis.fetch = async (_url, init) => {
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ results: [] }));
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test('the declared tool lets the model ask for recent or news results, with only the query required', () => {
  const [declaration] = webSearchTool.functionDeclarations;
  assert.equal(declaration.name, 'web_search');
  assert.deepEqual(declaration.parameters.required, ['query']);
  assert.deepEqual(declaration.parameters.properties.recent.enum, ['day', 'week', 'month', 'year']);
  assert.ok(declaration.parameters.properties.news);
  assert.match(declaration.description, /pas par date/);
});

test('recent and news from the model become a time range and the news topic', async () => {
  await executeWebSearch({ query: 'genshin 7.4', recent: 'month', news: true });
  assert.equal(body.query, 'genshin 7.4');
  assert.equal(body.time_range, 'month');
  assert.equal(body.topic, 'news');
});

test('without options the search is a plain one, and bad values are ignored', async () => {
  await executeWebSearch({ query: 'cats' });
  assert.ok(!('time_range' in body) && !('topic' in body));
  await executeWebSearch({ query: 'cats', recent: 'forever', news: 'yes' });
  assert.ok(!('time_range' in body) && !('topic' in body));
});
