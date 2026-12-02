import { lstat, readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import publication from '../../content/articles/publication.json';

const articlesDirectory = resolve('src/content/articles');
const imageDirectory = resolve(articlesDirectory, publication.imageFolder);

const mime: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif',
};

export async function getStaticPaths() {
  if (!imageDirectory.startsWith(articlesDirectory + sep)) throw new Error('Invalid article image directory');
  const directory = await lstat(imageDirectory).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (!directory) return [];
  if (!directory.isDirectory()) throw new Error('Article image directory must be a directory');

  const files = await readdir(imageDirectory, { recursive: true, withFileTypes: true });
  return files.flatMap(file => {
    const contentType = mime[extname(file.name).toLowerCase()];
    if (!file.isFile() || !contentType) return [];
    const source = join(file.parentPath, file.name);
    return [{
      params: { file: relative(imageDirectory, source).split(sep).join('/') },
      props: { source, contentType },
    }];
  });
}

export async function GET({ props: { source, contentType } }: { props: { source: string; contentType: string } }) {
  return new Response(await readFile(source), {
    headers: { 'Content-Type': contentType },
  });
}
