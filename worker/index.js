import { securityHeaders } from './security-headers.js';
import { likes } from './likes.js';
import { now, refreshNow } from './now.js';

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
  if (url.pathname.startsWith('/api/likes/')) return likes(request, env, url.pathname.slice('/api/likes/'.length));
  if (url.pathname === '/api/now') return now(request, env);
  if (url.pathname !== '/api/search') return env.ASSETS.fetch(request);
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  const query = url.searchParams.get('q')?.trim();
  if (!query || query.length > 256) return new Response(null, { status: 400 });

  try {
    const cacheKey = new URL('/api/search', url);
    cacheKey.search = new URLSearchParams({ version: env.VERSION.id, q: query }).toString();
    const cached = await caches.default.match(cacheKey.href);
    if (cached) return cached;
    const index = await env.ASSETS.fetch(new URL('/search-index.json', url));
    if (!index.ok) throw new Error('Search index unavailable');
    const articles = await index.json();
    const ranked = [];
    for (let start = 0; start < articles.length; start += 16) {
      const batch = articles.slice(start, start + 16);
      const contexts = batch.map(({ title, tags, body }) => ({
        text: [title, tags.join(' '), body.replace(/```[^]*?```/g, '').slice(0, 900)].join('\n'),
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
