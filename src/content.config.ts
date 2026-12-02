import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const collections = {
  projects: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/projects', generateId: ({ entry }) => entry.slice(0, -3) }),
    schema: z.object({
      title: z.string(), description: z.string(), repo: z.url(), date: z.coerce.date(),
      stack: z.array(z.string()), status: z.string(), featured: z.boolean().default(false), topRepoOrder: z.number().int().positive().optional(),
    }),
  }),
  articles: defineCollection({
    loader: glob({ pattern: ['*/index.md', 'articles/*.md'], base: './src/content/articles', generateId: ({ entry, data }) =>
      typeof data.siteSlug === 'string' ? data.siteSlug : entry.startsWith('articles/') ? entry.slice(9, -3) : entry.split('/')[0] }),
    schema: z.object({ title: z.string(), date: z.coerce.date(), description: z.string().default(''), topics: z.array(z.string()).optional(), tags: z.array(z.string()).default([]), pin: z.boolean().default(false), draft: z.boolean().default(false) }).transform(({ topics, tags, ...article }) => ({ ...article, tags: topics ?? tags })),
  }),
};
