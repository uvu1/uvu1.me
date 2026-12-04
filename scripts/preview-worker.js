import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const config = await read('wrangler.jsonc');
const { rateLimitNamespaceId, ...preview } = await read('config/wrangler-preview.json');
const { vars, secrets_store_secrets, ai, version_metadata, ratelimits } = config;
const searchLimit = ratelimits.find(limit => limit.name === 'SEARCH_INFERENCE_LIMIT');
if (!searchLimit) throw new Error('SEARCH_INFERENCE_LIMIT が本番設定にありません。');
config.env = {
  preview: {
    ...preview,
    vars,
    secrets_store_secrets,
    ai,
    version_metadata,
    ratelimits: [{ ...searchLimit, namespace_id: rateLimitNamespaceId }],
  },
};

const path = fileURLToPath(new URL(`.wrangler-preview-${randomUUID()}.json`, root));
await writeFile(path, JSON.stringify(config), { flag: 'wx' });
try {
  const child = Bun.spawn(['wrangler', ...process.argv.slice(2), '--env', 'preview', '--config', path], {
    cwd: fileURLToPath(root),
    stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
  });
  process.exitCode = await child.exited;
} finally {
  await unlink(path);
}
