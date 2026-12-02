import { getCollection } from 'astro:content';

export async function GET() {
  const articles = await getCollection('articles', ({ data }) => !data.draft);
  return Response.json(articles.sort((a, b) => +b.data.date - +a.data.date).map(({ id, data, body }) => ({
    id, title: data.title, tags: data.tags, body: body ?? '',
  })));
}
