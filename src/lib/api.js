import { searchIndexPath } from './site.js';

export const articleIdsPath = '/article-ids.json';
export const apiPrefix = '/api/';
export const searchPath = apiPrefix + 'search';
export const activityPath = apiPrefix + 'now';
export const likesPrefix = apiPrefix + 'likes/';
export const likesPath = slug => likesPrefix + encodeURIComponent(slug);
export const searchQueryLimit = 256;

export function normalizeSearchText(value) {
  return value.normalize('NFKC').toLowerCase().trim();
}

/** @param {{ id: string, data: { title: string, tags: string[] }, body?: string }} article */
export function searchIndexEntry({ id, data, body }) {
  return { id, title: data.title, tags: data.tags, body: body ?? '' };
}

/**
 * @param {typeof fetch} [fetchIndex]
 * @param {string | URL} [base]
 * @returns {Promise<ReturnType<typeof searchIndexEntry>[] | null>}
 */
export async function loadSearchIndex(fetchIndex = fetch, base) {
  const path = base ? new URL(searchIndexPath, base) : searchIndexPath;
  const response = await fetchIndex(path);
  return response.ok ? response.json() : null;
}
