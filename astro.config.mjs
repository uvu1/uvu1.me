import tailwindcss from '@tailwindcss/vite';
import { satteri } from '@astrojs/markdown-satteri';
import { writeFile } from 'node:fs/promises';
import { securityHeaders } from './worker/security-headers.js';
import { assetHeaders, assetHeadersPath, indexingDisabled, isPreviewBuild } from './config/asset-headers.js';
import { defineConfig } from 'astro/config';
import { apiPrefix } from './src/lib/api.js';
import { siteOrigin, xml } from './src/lib/site.js';
import { devOriginHeader, devSitePort, devWorkerHost, devWorkerPort } from './config/dev.js';

export default defineConfig({
  site: siteOrigin,
  integrations: [{
    name: 'site-sitemap',
    hooks: {
      'astro:build:done': async ({ pages, dir }) => {
        const headers = { ...securityHeaders };
        if (isPreviewBuild()) {
          await writeFile(new URL('robots.txt', dir), 'User-agent: *\nDisallow: /\n');
          Object.assign(headers, indexingDisabled);
        }
        await writeFile(new URL(assetHeadersPath, dir), assetHeaders(headers));
        const urls = pages.map(({ pathname }) => xml(new URL(pathname, siteOrigin).href));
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
          if (new URL(href, siteOrigin).origin === siteOrigin) return;
          ctx.setProperty(node, 'target', '_blank');
          ctx.setProperty(node, 'rel', 'noopener noreferrer');
        },
      },
    }] }),
  },
  server: { port: devSitePort },
  vite: {
    plugins: [tailwindcss()],
    build: { assetsInlineLimit: path => /\.(?:js|woff2?)$/.test(path) ? false : undefined },
    server: {
      strictPort: true,
      proxy: {
        [apiPrefix]: {
          target: `http://${devWorkerHost}:${devWorkerPort}`,
          configure(proxy) {
            proxy.on('proxyReq', (outgoing, incoming) => {
              if (incoming.headers.host) outgoing.setHeader(devOriginHeader, `http://${incoming.headers.host}`);
            });
          },
        },
      },
    },
  },
});
