import { activityPath } from './api.js';
export const activitySources = {
  discord: { label: 'Discord', refreshMinutes: 15, maxAgeMinutes: 30 },
  spotify: { label: 'Spotify', refreshMinutes: 1, maxAgeMinutes: 3 },
  wakatime: { label: 'WakaTime', refreshMinutes: 15, maxAgeMinutes: 30 },
};
export const activityLoading = '読み込み中…';
export const activityDisconnected = { text: '未連携' };
export const activityUnavailable = '現在取得できません。';
export const spotifyTrackUrl = id => 'https://open.spotify.com/track/' + encodeURIComponent(id);
export const activityRefreshParam = 'refresh';

export async function loadActivity(signal, manual = false) {
  const path = manual ? `${activityPath}?${activityRefreshParam}=1` : activityPath;
  const response = await fetch(path, { signal, cache: manual ? 'no-store' : 'default' });
  if (!response.ok) throw new Error('Activity unavailable');
  return response.json();
}
