import { getOrCreateLikeClientId } from '../src/lib/cookie.ts';
import { checkLikeRateLimit } from '../src/lib/like-ratelimit.ts';

export async function likes(request, env, encodedSlug) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const reply = (body, status = 200) => Response.json(body, { status, headers });
  if (!['GET', 'POST'].includes(request.method)) {
    headers.set('Allow', 'GET, POST');
    return reply({ error: 'Method not allowed' }, 405);
  }
  const write = request.method === 'POST';
  if (write && request.headers.get('Origin') !== new URL(request.url).origin) return reply({ error: 'Forbidden' }, 403);
  let slug;
  try { slug = decodeURIComponent(encodedSlug); } catch { return reply({ error: 'Invalid slug' }, 400); }
  const index = await env.ASSETS.fetch(new URL('/search-index.json', request.url));
  if (!index.ok) return reply({ error: 'Index unavailable' }, 503);
  if (!(await index.json()).some(article => article.id === slug)) return reply({ error: 'Article not found' }, 404);
  if (!env.LIKE_COOKIE_SECRET) return reply({ error: 'Likes unavailable' }, 503);
  const { clientId, setCookie } = await getOrCreateLikeClientId(request, env.LIKE_COOKIE_SECRET);
  if (setCookie) headers.set('Set-Cookie', setCookie);
  const db = env.DB;
  const ops = [];
  if (write) {
    const body = await request.json().catch(() => null);
    if (typeof body?.liked !== 'boolean') return reply({ error: 'Expected liked boolean' }, 400);
    const limit = await checkLikeRateLimit({ db, request, slug, clientId });
    for (const [key, value] of Object.entries(limit.headers)) headers.set(key, value);
    if (!limit.allowed) return reply({ error: 'Too many requests' }, 429);
    // Test membership and adjust the legacy aggregate in the same D1 transaction.
    if (body.liked) {
      ops.push(db.prepare(`INSERT INTO article_likes (slug, count) SELECT ?, 1 WHERE NOT EXISTS
        (SELECT 1 FROM article_like_clients WHERE slug=? AND client_id=?)
        ON CONFLICT(slug) DO UPDATE SET count=count+1, updated_at=CURRENT_TIMESTAMP`).bind(slug, slug, clientId),
        db.prepare('INSERT OR IGNORE INTO article_like_clients (slug,client_id) VALUES (?,?)').bind(slug, clientId));
    } else {
      ops.push(db.prepare(`UPDATE article_likes SET count=MAX(0,count-1), updated_at=CURRENT_TIMESTAMP WHERE slug=? AND EXISTS
        (SELECT 1 FROM article_like_clients WHERE slug=? AND client_id=?)`).bind(slug, slug, clientId),
        db.prepare('DELETE FROM article_like_clients WHERE slug=? AND client_id=?').bind(slug, clientId));
    }
  }
  ops.push(db.prepare(`SELECT COALESCE((SELECT count FROM article_likes WHERE slug=?),0) AS count,
    EXISTS(SELECT 1 FROM article_like_clients WHERE slug=? AND client_id=?) AS liked`).bind(slug,slug,clientId));
  const { count, liked } = (await db.batch(ops)).at(-1).results[0];
  return reply({ slug, count, liked: Boolean(liked) });
}
