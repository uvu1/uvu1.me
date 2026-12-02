import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const mime: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif',
};

export function getStaticPaths() {
  const files = import.meta.glob('/src/content/articles/images/**/*', { query: '?url' });
  return Object.keys(files).filter(file => mime[extname(file).toLowerCase()]).map(file => ({
    params: { file: file.slice('/src/content/articles/images/'.length) },
    props: { source: file.slice(1) },
  }));
}

export async function GET({ props }: { props: { source: string } }) {
  return new Response(await readFile(props.source), {
    headers: { 'Content-Type': mime[extname(props.source).toLowerCase()] },
  });
}
