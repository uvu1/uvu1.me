import { describe, test, expect, beforeEach, spyOn } from 'bun:test';
import { createHmac } from 'node:crypto';
import { checkLikeRateLimit } from '../src/lib/like-ratelimit';
import { getOrCreateLikeClientId } from '../src/lib/cookie';
import { Database } from 'bun:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { likes } from '../worker/likes';
import { now, refreshNow } from '../worker/now';

function database() {
  const sqlite = new Database(':memory:');
  for (const file of readdirSync('migrations').sort()) sqlite.exec(readFileSync('migrations/' + file, 'utf8'));
  function prepare(sql: string, args: any[] = []) {
    const statement = sqlite.query(sql);
    return {
      bind: (...values: any[]) => prepare(sql, values),
      first: () => statement.get(...args),
      run: () => statement.run(...args),
      all: () => ({ results: statement.all(...args) }),
    };
  }
  return { prepare, batch: (statements: ReturnType<typeof prepare>[]) => sqlite.transaction(() => statements.map(s => s.all()))() };
}
const url = 'https://preview.test/api/likes/demo';
const index = { fetch: (url: URL) => new URL(url).pathname === '/article-ids.json'
  ? Response.json(['demo']) : new Response(null, { status: 404 }) };
describe('migration', () => {
  let DB: ReturnType<typeof database>;
  beforeEach(() => { DB = database(); });
  test('accepts a previously signed like cookie and preserves duplicate handling', async () => {
    const secret = 'unit-test-only';
    const id = crypto.randomUUID();
    const signature = createHmac('sha256', secret).update(id).digest('base64url');
    const name = 'uvu1_client_id';
    const cookie = `${name}=old; ${name}=${id}.${signature}; ${name}=%ZZ`;
    const client = (value: string) => getOrCreateLikeClientId(new Request(url, { headers: { Cookie: value } }), secret);
    expect(await client(cookie)).toEqual({ clientId: id });
    const replacement = await client(cookie + '; ' + name + '=' + crypto.randomUUID() + '.' + signature);
    expect(replacement.clientId).not.toBe(id);
    const attributes = replacement.setCookie!.split('; ').slice(1).sort();
    expect(attributes).toEqual(['HttpOnly', 'Max-Age=31536000', 'Path=/', 'SameSite=Lax', 'Secure']);
  });
  test('preserves old totals and counts each signed client once across retries', async () => {
    const env = { DB, ASSETS: index, LIKE_COOKIE_SECRET: 'unit-test-only' };
    DB.prepare('INSERT INTO article_likes(slug,count) VALUES (?,?)').bind('demo', 23).run();
    const read = await likes(new Request(url), env, 'demo');
    expect((await read.json()).count).toBe(23);
    const cookie = read.headers.get('set-cookie')!.split(';')[0];
    const vote = (liked: boolean, origin = 'https://preview.test') => likes(new Request(url, {
      method: 'POST', headers: { Origin: origin, Cookie: cookie }, body: JSON.stringify({ liked }),
    }), env, 'demo');
    expect((await (await vote(true)).json()).count).toBe(24);
    expect((await (await vote(true)).json()).count).toBe(24);
    expect((await vote(false, 'https://other.test')).status).toBe(403);
    expect((await (await vote(false)).json()).count).toBe(23);
    expect((await likes(new Request(url), env, 'missing')).status).toBe(404);
  });
  test('enforces both like limits in the shared window', async () => {
    using clock = spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const request = new Request(url);
    const check = (clientId: string) => checkLikeRateLimit({ db: DB as unknown as D1Database, request, slug: 'demo', clientId });
    for (let i = 0; i < 20; i++) expect((await check('same')).allowed).toBe(true);
    expect(await check('same')).toMatchObject({ allowed: false, limit: 20, remaining: 0 });
    for (let i = 21; i < 60; i++) expect((await check(String(i))).allowed).toBe(true);
    const blocked = await check('new');
    expect(blocked).toMatchObject({ allowed: false, limit: 60, remaining: 0 });
    expect(new Headers(blocked.headers).get('retry-after')).toBe(String(blocked.retryAfter));
  });
  test('late cron cannot overwrite a newer snapshot; expired data is suppressed', async () => {
    const t = Math.floor(Date.now() / 900000) * 900000;
    await refreshNow({ scheduledTime: t }, { DB });
    await refreshNow({ scheduledTime: t - 900000 }, { DB });
    expect(DB.prepare('SELECT DISTINCT scheduled FROM now_snapshots').all().results).toEqual([{ scheduled: t }]);
    DB.prepare("UPDATE now_snapshots SET scheduled=0 WHERE source='discord'").run();
    const data = await (await now(new Request(url), { DB })).json();
    expect(data.wakatime.text).toBe('未連携');
    expect(data.discord.text).toBe('現在取得できません。');
  });
});
