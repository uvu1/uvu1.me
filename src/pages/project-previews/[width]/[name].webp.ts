import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectPreviewWidths } from '../../../lib/site.js';

const directory = 'public/projects';

export async function getStaticPaths() {
  const files = (await readdir(directory)).filter(file => file.endsWith('.webp'));
  return files.flatMap(file => projectPreviewWidths.map(width => ({
    params: { name: file.slice(0, -5), width: String(width) },
    props: { file, width },
  })));
}

export async function GET({ props: { file, width } }: { props: { file: string; width: number } }) {
  const image = await sharp(join(directory, file)).resize({ width }).webp({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/webp' } });
}
