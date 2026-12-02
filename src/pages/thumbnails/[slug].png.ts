import { publishedArticles, type Article } from '../../lib/articles';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { dateLabel, siteName, thumbnailSize, xml } from '../../lib/site.js';

export async function getStaticPaths() {
  return (await publishedArticles()).map(article => ({
    params: { slug: article.id }, props: { article },
  }));
}

export async function GET({ props: { article } }: { props: { article: Article } }) {
  const { title, tags, date } = article.data;
  const { width, height: canvasHeight } = thumbnailSize;
  const seed = createHash('sha256').update(article.id).digest();
  const colors = ['#176481', '#734174', '#315698', '#356b64'];
  const accent = colors[seed[0] % colors.length];
  const rings = Array.from({ length: 6 }, (_, i) =>
    `<circle cx="${990 + seed[1] % 160}" cy="${145 + seed[2] % 150}" r="${68 + i * 54}" fill="none" stroke="${accent}" opacity=".18" stroke-width="${i === 2 ? 9 : 3}"/>`).join('');
  const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${canvasHeight}">
    <rect width="${width}" height="${canvasHeight}" fill="#f4f4ee"/>${rings}
    <path d="M0 0H18V${canvasHeight}H0Z" fill="${accent}"/><path d="M65 115h1070M65 516h1070" stroke="#a1b3b9"/>
    <circle cx="1113" cy="72" r="12" fill="#ff83b1"/></svg>`);
  const fontfile = resolve('src/assets/fonts/NotoSansJP-Bold.ttf');
  async function lettering(value: string, size: number, color: string, maxHeight: number) {
    const layer = await sharp({ text: {
      text: `<span foreground="${color}">${xml(value)}</span>`, font: `Noto Sans JP Bold ${size}`,
      fontfile, width: 1030, wrap: 'word-char', rgba: true,
    } }).trim({ threshold: 0 }).png().toBuffer();
    return sharp(layer).resize({ width: 1030, height: maxHeight, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  }
  const [mast, headline, meta] = await Promise.all([
    lettering(`${siteName}  /  ARTICLES`, 28, accent, 42),
    lettering(title, 66, '#102b40', 320),
    lettering([dateLabel(date), ...tags.slice(0, 3).map(t => '#' + t)].join('     '), 25, accent, 54),
  ]);
  const height = (await sharp(headline).metadata()).height!;
  const bytes = await sharp(base).composite([
    { input: mast, left: 66, top: 54 }, { input: headline, left: 64, top: Math.round(315 - height / 2) },
    { input: meta, left: 66, top: 549 },
  ]).png().toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } });
}
