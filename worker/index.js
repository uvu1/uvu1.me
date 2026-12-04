import { securityHeaders } from './security-headers.js';
import { likes } from './likes.js';
import { now, refreshNow } from './now.js';
import { activityPath, likesPrefix, searchPath } from '../src/lib/api.js';
import { search } from './search.js';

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
  if (url.pathname === searchPath) return search(request, env, url);
  return env.ASSETS.fetch(request);
}
