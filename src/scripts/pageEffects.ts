export function hasModifierKey(event: MouseEvent) {
  return event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
}

export function disconnectOnAbort(observer: { disconnect(): void }, signal: AbortSignal) {
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}

export function pageTimeout(signal: AbortSignal) {
  let timer = 0;
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  return (callback: () => void, delay: number) => {
    clearTimeout(timer);
    if (!signal.aborted) timer = window.setTimeout(callback, delay);
  };
}

export function reducedMotionPreference() {
  return matchMedia('(prefers-reduced-motion: reduce)');
}

export function latestOperation(signal: AbortSignal) {
  let revision = 0;
  return {
    invalidate() { revision++; },
    start() {
      const attempt = ++revision;
      return () => !signal.aborted && revision === attempt;
    },
  };
}

export async function closeDialog(dialog: HTMLDialogElement) {
  if (dialog.hasAttribute('data-closing')) return false;
  dialog.setAttribute('data-closing', '');
  await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
  dialog.close();
  dialog.removeAttribute('data-closing');
  return dialog.isConnected;
}

export function animateDialogDismissal(dialog: HTMLDialogElement, signal: AbortSignal) {
  const dismiss = (event: Event) => {
    event.preventDefault();
    void closeDialog(dialog);
  };
  dialog.addEventListener('cancel', dismiss, { signal });
  dialog.addEventListener('submit', dismiss, { signal });
}
