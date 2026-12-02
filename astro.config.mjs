import { satteri } from '@astrojs/markdown-satteri';
import { writeFile } from 'node:fs/promises';
import { securityHeaders } from './worker/security-headers.js';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://uvu1.me',
  integrations: [{
    name: 'site-sitemap',
    hooks: {
      'astro:build:done': async ({ pages, dir }) => {
        const headers = { ...securityHeaders };
        if (process.env.SITE_PREVIEW === '1') {
          await writeFile(new URL('robots.txt', dir), 'User-agent: *\nDisallow: /\n');
          headers['X-Robots-Tag'] = 'noindex, nofollow';
        }
        const rules = Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`);
        await writeFile(new URL('_headers', dir), ['/*', ...rules, ''].join('\n'));
        const urls = pages.map(({ pathname }) => new URL(pathname, 'https://uvu1.me').href.replaceAll('&', '&amp;'));
        await writeFile(new URL('sitemap.xml', dir), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          urls.map(url => '<url><loc>' + url + '</loc></url>').join('') + '</urlset>');
      },
    },
  }],
  markdown: {
    processor: satteri({ hastPlugins: [{
      name: 'external-article-links',
      element: {
        filter: ['a'],
        visit(node, ctx) {
          const href = node.properties?.href;
          if (!href || !/^(https?:)?\/\//i.test(href)) return;
          if (new URL(href, 'https://uvu1.me').origin === 'https://uvu1.me') return;
          ctx.setProperty(node, 'target', '_blank');
          ctx.setProperty(node, 'rel', 'noopener noreferrer');
        },
      },
    }] }),
  },
  server: { port: 4321 },
  vite: {
    build: { assetsInlineLimit: path => path.endsWith('.js') ? false : undefined },
    server: { strictPort: true, proxy: { '/api/': 'http://127.0.0.1:8787' } },
  },
});
