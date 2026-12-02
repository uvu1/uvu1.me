import { getCollection } from 'astro:content';
import { description, thumbnail, xml } from '../lib/publication';

export async function GET({ site }: { site: URL }) {
  const articles = (await getCollection('articles', ({data}) => !data.draft)).sort((a,b) => +b.data.date - +a.data.date);
  const items = articles.map(article => {
    const guid = new URL('/articles/' + encodeURIComponent(article.id), site).href;
    return `<item><title>${xml(article.data.title)}</title><link>${guid}/</link><guid isPermaLink="true">${guid}</guid>
      <description>${xml(description(article))}</description><pubDate>${article.data.date.toUTCString()}</pubDate>
      ${article.data.tags.map(tag => `<category>${xml(tag)}</category>`).join('')}
      <media:thumbnail url="${new URL(thumbnail(article.id), site)}" width="1200" height="630"/></item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
    <title>uvu1.me</title><link>${site}</link><description>記事一覧</description><language>ja</language>${items.join('')}</channel></rss>`,
    {headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});
}
