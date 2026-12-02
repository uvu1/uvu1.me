import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { securityHeaders } from '../worker/security-headers.js';

const read = path => readFile(join('dist', path), 'utf8');
const headerRules = (await read('_headers')).split('\n').map(line => line.trim());
for (const [name, value] of Object.entries(securityHeaders)) assert(headerRules.includes(`${name}: ${value}`), name);
assert.equal(headerRules.includes('X-Robots-Tag: noindex, nofollow'), process.env.SITE_PREVIEW === '1');
const articles = JSON.parse(await read('search-index.json'));
assert(articles.length > 0, '記事サブモジュールが空です');
const rss = await read('rss.xml');
const sitemap = await read('sitemap.xml');
const listing = await read('articles/index.html');
for (const { id } of articles) {
  const path = '/articles/' + encodeURIComponent(id);
  const image = '/thumbnails/' + encodeURIComponent(id) + '.png';
  const page = await read(path + '/index.html');
  assert(rss.includes(`<guid isPermaLink="true">https://uvu1.me${path}</guid>`), id);
  assert(sitemap.includes('https://uvu1.me' + path + '/'), id);
  assert(page.includes('https://uvu1.me' + image) && listing.includes(image), id);
  const meta = await sharp(join('dist', image)).metadata();
  assert.equal(meta.width, 1200);
  assert.equal(meta.height, 630);
}
const projects = (await readdir('src/content/projects')).filter(p => p.endsWith('.md'));
const page = await read('projects/index.html');

for (const file of projects) {
  const id = file.slice(0, -3);
  const source = await readFile(join('src/content/projects', file), 'utf8');
  const repo = source.match(/^repo:\s*['"]?(https:\/\/github\.com\/[^\s'"]+)/m)?.[1];
  assert(repo && page.includes(`href="${repo}"`), id);
  if (/^topRepoOrder:/m.test(source)) {
    const image = '/projects/' + id + '.webp';
    assert(page.includes('src="' + image + '"'), id);
    assert.equal((await sharp(join('dist', image)).metadata()).format, 'webp');
  }
}
console.log(`${articles.length} articles, ${projects.length} projects`);
