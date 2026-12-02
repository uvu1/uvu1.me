import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import publication from './content/articles/publication.json';

const articlePrefix = publication.articleFolder + '/';
const { defaults } = publication;
const articleSchema = z.object({
  title: z.string(),
  date: z.coerce.date(),
  description: z.string().default(defaults.description),
  topics: z.array(z.string()).max(publication.maxTopics).optional(),
  tags: z.array(z.string()).default(defaults.topics),
  pin: z.boolean().default(defaults.pin),
  draft: z.boolean().default(defaults.draft),
});

export const collections = {
  projects: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/projects', generateId: ({ entry }) => entry.slice(0, -3) }),
    schema: z.object({
      title: z.string(), description: z.string(), repo: z.url(), date: z.coerce.date(),
      stack: z.array(z.string()), status: z.string(), featured: z.boolean().default(false), topRepoOrder: z.number().int().positive().optional(),
    }),
  }),
  articles: defineCollection({
    loader: glob({ pattern: ['*/index.md', articlePrefix + '*.md'], base: './src/content/articles', generateId: ({ entry, data }) =>
      typeof data.siteSlug === 'string' ? data.siteSlug : entry.startsWith(articlePrefix) ? entry.slice(articlePrefix.length, -3) : entry.split('/')[0] }),
    schema: articleSchema.transform(({ topics, tags, ...article }) => ({ ...article, tags: topics ?? tags })),
  }),
};
