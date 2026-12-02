import worker from './index.js';
import { devOriginHeader } from '../config/dev.js';
import { activityPath } from '../src/lib/api.js';
import { activityRefreshParam, spotifyTrackUrl } from '../src/lib/activity.js';
import { siteOrigin } from '../src/lib/site.js';

let lastArtwork;

async function spotifyArtwork(id) {
  if (lastArtwork?.id === id) return lastArtwork;
  const url = new URL('https://open.spotify.com/oembed');
  url.searchParams.set('url', spotifyTrackUrl(id));
  const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) return;
  const { title, thumbnail_url: artworkUrl } = await response.json();
  if (typeof artworkUrl !== 'string' || !artworkUrl.startsWith('https://')) return;
  lastArtwork = { id, title, artworkUrl };
  return lastArtwork;
}

async function publicActivity(manual) {
  const url = new URL(activityPath, siteOrigin);
  if (manual) url.searchParams.set(activityRefreshParam, String(Date.now()));
  const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) return;
  const activity = await response.json();
  const spotify = activity.spotify;
  if (spotify?.trackId && !spotify.artworkUrl) {
    const artwork = await spotifyArtwork(spotify.trackId).catch(() => undefined);
    if (artwork) {
      spotify.artworkUrl = artwork.artworkUrl;
      if (typeof artwork.title === 'string') {
        spotify.title ??= artwork.title;
        const prefix = `${spotify.title} — `;
        if (spotify.text?.startsWith(prefix)) spotify.artist ??= spotify.text.slice(prefix.length);
      }
    }
  }
  const cacheControl = manual ? 'no-store' : response.headers.get('Cache-Control') ?? 'no-store';
  return Response.json(activity, { headers: { 'Cache-Control': cacheControl } });
}

function atDevOrigin(input, origin) {
  const path = new URL(input instanceof Request ? input.url : input);
  const url = new URL(origin);
  url.pathname = path.pathname;
  url.search = path.search;
  return url;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === activityPath) {
      const activity = await publicActivity(url.searchParams.has(activityRefreshParam)).catch(() => undefined);
      if (activity) return activity;
    }
    const assets = { fetch: input => fetch(atDevOrigin(input, env.ASTRO_DEV_ORIGIN)) };
    const origin = request.headers.get(devOriginHeader) ?? env.ASTRO_DEV_ORIGIN;
    return worker.fetch(new Request(atDevOrigin(request, origin), request), { ...env, ASSETS: assets });
  },
};
