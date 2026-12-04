import { describe, test, expect, beforeEach } from 'bun:test';
import { createHmac } from 'node:crypto';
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
const index = { fetch: () => Response.json([{ id: 'demo' }]) };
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
