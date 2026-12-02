import { discord } from './discord.js';
import { requireMethod } from './http.js';
import { activityDisconnected, activitySources, activityUnavailable } from '../src/lib/activity.js';

async function spotify(env) {
  const id = env.SPOTIFY_CLIENT_ID;
  if (!id) return activityDisconnected;
  const [secret, refresh] = await Promise.all([
    env.SPOTIFY_CLIENT_SECRET?.get(),
    env.SPOTIFY_REFRESH_TOKEN?.get(),
  ]);
  if (!secret || !refresh) return activityDisconnected;
  const token = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(id + ':' + secret) },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
  });
  if (!token.ok) throw new Error('Spotify authorization failed');
  const { access_token } = await token.json();
  const response = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: 'Bearer ' + access_token },
  });
  if (!response.ok) throw new Error('Spotify unavailable');
  const player = response.status === 204 ? null : await response.json();
  if (!player?.is_playing || player.item?.type !== 'track') return { text: '現在再生中の曲はありません。' };
  const track = player.item;
  const artist = track.artists.map(item => item.name).join(', ');
  return {
    text: `${track.name} — ${artist}`,
    trackId: track.id,
    title: track.name,
    artist,
    album: track.album?.name,
    artworkUrl: track.album?.images?.[0]?.url,
    progressMs: player.progress_ms,
    durationMs: track.duration_ms,
  };
}

async function wakatime(env) {
  const apiKey = await env.WAKATIME_API_KEY?.get();
  if (!apiKey) return activityDisconnected;
  const response = await fetch('https://wakatime.com/api/v1/users/current/status_bar/today', {
    headers: { Authorization: 'Basic ' + btoa(apiKey) },
  });
  if (!response.ok) throw new Error('WakaTime unavailable');
  const { data } = await response.json();
  const minutes = Math.floor(data.grand_total.total_seconds / 60);
  const language = data.languages?.[0]?.name;
  return { text: '今日のコーディング：' + minutes + '分' + (language ? ' · ' + language : '') };
}

const sources = { spotify, wakatime, discord };
const unavailable = { text: activityUnavailable };

export async function refreshNow({ scheduledTime }, env) {
  const minute = Math.floor(scheduledTime / 60000);
  await Promise.all(Object.entries(activitySources).map(async ([name, { refreshMinutes }]) => {
    if (minute % refreshMinutes !== 0) return;
    const load = sources[name];
    let item;
    try {
      item = { ...await load(env), checkedAt: new Date().toISOString() };
    } catch {
      item = unavailable;
    }
    await env.DB.prepare(`
      INSERT INTO now_snapshots (source, scheduled, value) VALUES (?, ?, ?)
      ON CONFLICT(source) DO UPDATE SET scheduled=excluded.scheduled, value=excluded.value
      WHERE excluded.scheduled >= now_snapshots.scheduled
    `).bind(name, scheduledTime, JSON.stringify(item)).run();
  }));
}

export async function now(request, env) {
  const methodError = requireMethod(request);
  if (methodError) return methodError;
  const result = Object.fromEntries(Object.keys(activitySources).map(key => [key, unavailable]));
  const { results } = await env.DB.prepare('SELECT source, scheduled, value FROM now_snapshots').all();
  for (const { source, scheduled, value } of results) {
    if (!Object.hasOwn(activitySources, source)) continue;
    if (Date.now() - scheduled <= activitySources[source].maxAgeMinutes * 60000) result[source] = JSON.parse(value);
  }
  return Response.json(result, { headers: { 'Cache-Control': 'public, max-age=30' } });
}
