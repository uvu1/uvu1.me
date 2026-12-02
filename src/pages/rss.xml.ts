import { publishedArticles } from '../lib/articles';
import { description } from '../lib/publication';
import { articleGuid, articlePath, siteName, thumbnail, thumbnailSize, xml } from '../lib/site.js';

export async function GET({ site }: { site: URL }) {
  const articles = await publishedArticles();
  const items = articles.map(article => {
    const link = new URL(articlePath(article.id), site).href;
    const guid = articleGuid(article.id, site);
    return `<item><title>${xml(article.data.title)}</title><link>${xml(link)}</link><guid isPermaLink="true">${xml(guid)}</guid>
      <description>${xml(description(article))}</description><pubDate>${article.data.date.toUTCString()}</pubDate>
      ${article.data.tags.map(tag => `<category>${xml(tag)}</category>`).join('')}
      <media:thumbnail url="${new URL(thumbnail(article.id), site)}" width="${thumbnailSize.width}" height="${thumbnailSize.height}"/></item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
    <title>${siteName}</title><link>${site}</link><description>記事一覧</description><language>ja</language>${items.join('')}</channel></rss>`,
    {headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});
}
