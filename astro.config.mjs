import tailwindcss from '@tailwindcss/vite';
import { satteri } from '@astrojs/markdown-satteri';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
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
        const themeInit = await readFile(new URL('./src/scripts/theme-init.js', import.meta.url));
        const hash = createHash('sha256').update(themeInit).digest('base64');
        const headers = {
          ...securityHeaders,
          'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("script-src 'self'", `script-src 'self' 'sha256-${hash}'`),
        };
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
    css: {
      postcss: { plugins: [{
        postcssPlugin: 'basecoat-used-components',
        OnceExit(root) {
          root.walkAtRules('layer', layer => {
            if (layer.params !== 'vega') return;
            layer.walkRules(rule => {
              // Tailwind also emits component selectors inside @media and @supports.
              for (let parent = rule.parent; parent !== layer; parent = parent.parent) {
                if (parent.type === 'rule') return;
              }
              const selectors = rule.selectors.filter(selector => /^\.(btn|input|badge|card)(?![\w-])/.test(selector));
              if (selectors.length) rule.selectors = selectors;
              else rule.remove();
            });
          });
        },
      }] },
    },
    build: {
      assetsInlineLimit(path, content) {
        if (path.endsWith('.css')) return content.length <= 10 * 1024;
        if (/\.(?:js|woff2?)$/.test(path)) return false;
      },
    },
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
