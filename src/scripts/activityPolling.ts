import { loadActivity } from '../lib/activity.js';
import { pageTimeout } from './pageEffects';

export function activityPolling(
  root: HTMLElement,
  signal: AbortSignal,
  interval: number,
  render: (activity?: Awaited<ReturnType<typeof loadActivity>>) => void,
  canRefresh = () => true,
) {
  const refreshButton = import.meta.env.DEV
    ? root.querySelector<HTMLButtonElement>('[data-activity-refresh]')
    : null;
  const schedule = pageTimeout(signal);
  let loading = false;

  async function refresh(manual = false) {
    if (signal.aborted || loading || !canRefresh()) return;
    loading = true;
    if (refreshButton) refreshButton.disabled = true;
    const activity = await loadActivity(signal, manual).catch(() => undefined);
    loading = false;
    if (signal.aborted) return;
    if (refreshButton) refreshButton.disabled = false;
    if (canRefresh()) {
      render(activity);
      schedule(refresh, interval);
    }
  }

  refreshButton?.addEventListener('click', () => void refresh(true), { signal });
  return refresh;
}
