const TAVILY_API_URL = 'https://api.tavily.com/search';

export async function tavilySearch(query, { maxResults = 3 } = {}) {
  const response = await fetch(TAVILY_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      max_results: maxResults,
    }),
  });

  if (!response.ok) {
    throw new Error(`Tavily API error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  return (data.results ?? []).map((r) => ({ title: r.title, url: r.url, content: r.content }));
}
