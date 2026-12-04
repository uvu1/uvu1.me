import publication from '../content/articles/publication.json' with { type: 'json' };

export const { siteOrigin } = publication;
export const siteName = new URL(siteOrigin).hostname;
export const routes = {
  home: '/',
  about: '/about/',
  articles: '/articles/',
  projects: '/projects/',
  tags: '/tags/',
  search: '/search/',
  rss: '/rss.xml',
};
export const thumbnailSize = { width: 1200, height: 630 };

export const articlePath = slug => routes.articles + encodeURIComponent(slug) + '/';
export const thumbnail = slug => '/thumbnails/' + encodeURIComponent(slug) + '.png';
export const tagPath = tag => routes.tags + encodeURIComponent(tag) + '/';
export const articleShareUrl = (slug, origin = siteOrigin) => new URL(articlePath(slug), origin).href;
export const articleGuid = (slug, origin = siteOrigin) => new URL(articlePath(slug).slice(0, -1), origin).href;
export const projectImage = (id, suffix = '') => routes.projects + encodeURIComponent(id) + suffix + '.webp';
export const projectPreviewWidths = [400, 640, 960, 1280];
export const projectSrcset = name => projectPreviewWidths.map(width =>
  `/project-previews/${width}/${encodeURIComponent(name)}.webp ${width}w`,
).join(', ');
export const searchIndexPath = '/search-index.json';
export const dateLabel = date => date.toISOString().slice(0, 10);
export const xml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
