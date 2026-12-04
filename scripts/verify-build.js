import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { apiPrefix, articleIdsPath, searchQueryLimit } from '../src/lib/api.js';
import { articleGuid, articlePath, projectImage, routes, searchIndexPath, siteOrigin, thumbnail, thumbnailSize } from '../src/lib/site.js';
import { securityHeaders } from '../worker/security-headers.js';
import { assetHeadersPath, indexingDisabled, isPreviewBuild } from '../config/asset-headers.js';

const read = path => readFile(join('dist', path), 'utf8');
const wrangler = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
assert.deepEqual(wrangler.assets.run_worker_first, [apiPrefix + '*'], 'Worker API route prefix');
const headerRules = (await read(assetHeadersPath)).split('\n').map(line => line.trim());
const home = await read('index.html');
const bootstrap = home.match(/<script>([^<]*localStorage[^<]*)<\/script>/)?.[1];
assert(bootstrap, 'Inline theme bootstrap');
const hash = createHash('sha256').update(bootstrap).digest('base64');
for (const [name, value] of Object.entries(securityHeaders)) {
  const expected = value.replace("script-src 'self'", `script-src 'self' 'sha256-${hash}'`);
  assert(headerRules.includes(`${name}: ${expected}`), name);
}
for (const [name, value] of Object.entries(indexingDisabled)) {
  assert.equal(headerRules.includes(`${name}: ${value}`), isPreviewBuild());
}
const articles = JSON.parse(await read(searchIndexPath));
assert.deepEqual(JSON.parse(await read(articleIdsPath)).sort(), articles.map(article => article.id).sort());
assert(articles.length > 0, '記事サブモジュールが空です');
const rss = await read(routes.rss);
assert(rss.includes('<guid isPermaLink="true">https://uvu1.me/articles/abc464</guid>'), 'Existing RSS GUID for abc464');
const bundledAssets = await readdir(join('dist', '_astro'), { recursive: true });
assert(!bundledAssets.some(asset => /(?:\.mdx?$|(?:^|[/\\])qiita\..+\.js$)/i.test(asset)), 'Article source files must not be published as assets');
const sitemap = await read('sitemap.xml');
const listing = await read(routes.articles + 'index.html');
const search = await read(routes.search + 'index.html');
assert(search.includes(`maxlength="${searchQueryLimit}"`), 'Search input length');
const images = listing.match(/<img\b[^>]*>/g) ?? [];
const rssImages = rss.match(/<media:thumbnail\b[^>]*>/g) ?? [];
const hasThumbnailSize = element => element?.includes(`width="${thumbnailSize.width}"`)
  && element.includes(`height="${thumbnailSize.height}"`);
for (const { id } of articles) {
  const path = articlePath(id);
  const image = thumbnail(id);
  const page = await read(path + 'index.html');
  assert(rss.includes(`<guid isPermaLink="true">${articleGuid(id)}</guid>`), id);
  assert(sitemap.includes(siteOrigin + path), id);
  assert(page.includes(siteOrigin + image), id);
  assert(hasThumbnailSize(images.find(element => element.includes(`src="${image}"`))), id);
  assert(hasThumbnailSize(rssImages.find(element => element.includes(`url="${siteOrigin}${image}"`))), id);
  const meta = await sharp(join('dist', image)).metadata();
  assert.equal(meta.width, thumbnailSize.width);
  assert.equal(meta.height, thumbnailSize.height);
}
const projects = (await readdir('src/content/projects')).filter(p => p.endsWith('.md'));
const page = await read(routes.projects + 'index.html');

for (const file of projects) {
  const id = file.slice(0, -3);
  const source = await readFile(join('src/content/projects', file), 'utf8');
  const repo = source.match(/^repo:\s*['"]?(https:\/\/github\.com\/[^\s'"]+)/m)?.[1];
  assert(repo && page.includes(`href="${repo}"`), id);
  if (/^topRepoOrder:/m.test(source)) {
    const image = projectImage(id);
    assert(page.includes('src="' + image + '"'), id);
    assert.equal((await sharp(join('dist', image)).metadata()).format, 'webp');
  }
}
console.log(`${articles.length} articles, ${projects.length} projects`);
