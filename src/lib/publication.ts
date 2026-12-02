import type { Article } from './articles';
import { markdownLinkText, withoutCodeBlocks } from './markdown.js';

export function description(article: Article) {
  if (article.data.description) return article.data.description;
  const body = withoutCodeBlocks(article.body)
    .split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).join(' ');
  return markdownLinkText(body).replace(/[*_`~]/g, '').slice(0, 150) || article.data.title;
}

export function readingMinutes(body: string | undefined) {
  const text = markdownLinkText(withoutCodeBlocks(body, ' ')).replace(/https?:\/\/[^\s<>]+/g, ' ');
  const japaneseCharacters = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu)?.length ?? 0;
  const latinWords = text.match(/[\p{Script=Latin}\p{N}]+/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(japaneseCharacters / 500 + latinWords / 200));
}
