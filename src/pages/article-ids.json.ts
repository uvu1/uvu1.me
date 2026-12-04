import { publishedArticles } from '../lib/articles';

export async function GET() {
  return Response.json((await publishedArticles()).map(article => article.id));
}
