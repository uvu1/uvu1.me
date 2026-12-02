import { publishedArticles } from '../lib/articles';
import { searchIndexEntry } from '../lib/api.js';

export async function GET() {
  const articles = await publishedArticles();
  return Response.json(articles.map(searchIndexEntry));
}
