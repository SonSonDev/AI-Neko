const TAVILY_API_URL = 'https://api.tavily.com/search';
const TIME_RANGES = new Set(['day', 'week', 'month', 'year']);

// Search through Tavily. Results are ranked by relevance only, which favours old reference pages, so the
// caller can narrow them: `news` uses Tavily's news topic and `timeRange` ("day", "week", "month" or "year")
// keeps pages published in that period (Tavily's own estimate of the date; undated pages are kept).
// Each result carries `published_date` (null when Tavily cannot tell) so the date can be judged.
export async function tavilySearch(query, { maxResults = 6, news = false, timeRange } = {}) {
  const body = { query, max_results: maxResults, include_published_date: true };
  if (news) body.topic = 'news';
  if (TIME_RANGES.has(timeRange)) body.time_range = timeRange;

  const response = await fetch(TAVILY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Tavily API error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  return (data.results ?? []).map((r) => ({
    title: r.title,
    url: r.url,
    content: r.content,
    published_date: r.published_date ?? null,
  }));
}
