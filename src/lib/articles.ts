import { getCollection, type CollectionEntry } from 'astro:content';

export type Article = CollectionEntry<'articles'>;

export async function publishedArticles({ tag, oldestFirst = false }: { tag?: string; oldestFirst?: boolean } = {}) {
  const articles = await getCollection('articles', ({ data }) => !data.draft && (tag === undefined || data.tags.includes(tag)));
  return articles.sort((a, b) => {
    const dateOrder = a.data.date.getTime() - b.data.date.getTime();
    return oldestFirst ? dateOrder || a.id.localeCompare(b.id) : -dateOrder;
  });
}

export async function publishedTagCounts() {
  const counts = new Map<string, number>();
  for (const { data } of await publishedArticles()) {
    for (const tag of new Set(data.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return counts;
}
