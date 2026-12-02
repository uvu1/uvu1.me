import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { devSitePort, devWorkerHost, devWorkerPort } from '../config/dev.js';

const args = process.argv.slice(2);
const resolvedArgs = args.map((arg, index) => arg === '--host' && (!args[index + 1] || args[index + 1].startsWith('-'))
  ? '--host=0.0.0.0' : arg);
const { values } = parseArgs({ args: resolvedArgs, strict: false, options: { host: { type: 'string' }, port: { type: 'string' } } });
const astroArgs = ['astro', 'dev', ...args];
const options = { stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' };
if (['stop', 'status', 'logs'].includes(args[0]) || args.includes('--help') || args.includes('-h')) {
  process.exit(await Bun.spawn(astroArgs, options).exited);
}

const port = Number(values.port ?? devSitePort);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('開発サーバーには固定ポートを指定してください。');
const siteOrigin = new URL('http://localhost');
if (typeof values.host === 'string' && !['0.0.0.0', '::'].includes(values.host)) siteOrigin.hostname = values.host;
siteOrigin.port = String(port);

const localDirectory = resolve('.wrangler/local-dev');
const configPath = join(localDirectory, 'wrangler.json');
const statePath = resolve('.wrangler/state');
const production = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
await mkdir(localDirectory, { recursive: true, mode: 0o700 });
await writeFile(join(localDirectory, '.dev.vars'), `LIKE_COOKIE_SECRET=${randomBytes(32).toString('hex')}\n`, {
  flag: 'wx', mode: 0o600,
}).catch(error => {
  if (error.code !== 'EEXIST') throw error;
});
await writeFile(configPath, JSON.stringify({
  name: `${production.name}-local`,
  main: resolve('worker/local.js'),
  compatibility_date: production.compatibility_date,
  d1_databases: production.d1_databases.map(database => ({ ...database, migrations_dir: resolve('migrations') })),
  vars: { ASTRO_DEV_ORIGIN: siteOrigin.origin },
}));

const wranglerArgs = ['--config', configPath, '--local', '--persist-to', statePath];
const wranglerOptions = {
  ...options,
  env: { ...process.env, CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: join(localDirectory, 'wrangler.log') },
};
const migrated = await Bun.spawn(['wrangler', 'd1', 'migrations', 'apply', 'DB', ...wranglerArgs], {
  ...wranglerOptions, stdin: 'ignore', env: { ...wranglerOptions.env, CI: '1' },
}).exited;
if (migrated) process.exit(migrated);

const servers = [
  Bun.spawn(['wrangler', 'dev', ...wranglerArgs, '--ip', devWorkerHost, '--port', String(devWorkerPort), '--show-interactive-dev-session=false'], wranglerOptions),
];
function stop() {
  for (const server of servers) if (server.exitCode === null) server.kill();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
try {
  servers.push(Bun.spawn(astroArgs, { ...options, env: { ...process.env, ASTRO_DEV_BACKGROUND: '0' } }));
  process.exitCode = await Promise.race(servers.map(server => server.exited));
} finally {
  stop();
  await Promise.all(servers.map(server => server.exited));
}
