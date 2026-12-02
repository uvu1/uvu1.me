import { securityHeaders } from './security-headers.js';
import { likes } from './likes.js';
import { now, refreshNow } from './now.js';
import { requireMethod } from './http.js';
import { activityPath, likesPrefix, loadSearchIndex, normalizeSearchText, searchPath, searchQueryLimit } from '../src/lib/api.js';
import { articleSearchText, withoutCodeBlocks } from '../src/lib/markdown.js';

export default {
  scheduled: refreshNow,
  async fetch(request, env) {
    let result;
    try {
      result = await route(request, env);
    } catch (error) {
      console.error('Request failed', error instanceof Error ? error.name : 'UnknownError');
      result = Response.json({ error: 'Internal server error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    const response = new Response(result.body, result);
    for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value);
    return response;
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith(likesPrefix)) return likes(request, env, url.pathname.slice(likesPrefix.length));
  if (url.pathname === activityPath) return now(request, env);
  if (url.pathname !== searchPath) return env.ASSETS.fetch(request);
  const methodError = requireMethod(request);
  if (methodError) return methodError;
  const query = normalizeSearchText(url.searchParams.get('q') ?? '');
  if (!query || query.length > searchQueryLimit) return new Response(null, { status: 400 });

  try {
    const cacheKey = new URL(searchPath, url);
    cacheKey.search = new URLSearchParams({ version: env.VERSION.id, q: query }).toString();
    const cached = await caches.default.match(cacheKey.href);
    if (cached) return cached;
    const articles = await loadSearchIndex(env.ASSETS.fetch.bind(env.ASSETS), url);
    if (!articles) throw new Error('Search index unavailable');
    const ranked = [];
    for (let start = 0; start < articles.length; start += 16) {
      const batch = articles.slice(start, start + 16);
      const contexts = batch.map(({ title, tags, body }) => ({
        text: articleSearchText({ title, tags, body: withoutCodeBlocks(body).slice(0, 900) }, '\n'),
      }));
      const { success } = await env.SEARCH_INFERENCE_LIMIT.limit({ key: 'search' });
      if (!success) return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
      const { response } = await env.AI.run('@cf/baai/bge-reranker-base', {
        query, contexts, top_k: Math.min(5, batch.length),
      });
      for (const { id, score } of response) ranked.push({ id: batch[id].id, score });
    }
    const ids = ranked.sort((a, b) => b.score - a.score).slice(0, 5).map(item => item.id);
    const result = Response.json(ids, { headers: { 'Cache-Control': 'public, max-age=300' } });
    await caches.default.put(cacheKey.href, result.clone());
    return result;
  } catch {
    return new Response(null, { status: 503 });
  }
}
