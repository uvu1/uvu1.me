import type { CollectionEntry } from 'astro:content';

export const thumbnail = (slug: string) => '/thumbnails/' + encodeURIComponent(slug) + '.png';
export const xml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function description(article: CollectionEntry<'articles'>) {
  return article.data.description || (article.body ?? '').replace(/```[^]*?```/g, '')
    .split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/[*_`~]/g, '').slice(0, 150) || article.data.title;
}
