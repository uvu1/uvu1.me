// Bundled scripts run once, but each visit can supply a new element.
export function onPageElement<T extends HTMLElement>(
  selector: string,
  mount: (element: T, signal: AbortSignal) => void,
) {
  let current: T | null = null;
  function mountCurrent() {
    const element = document.querySelector<T>(selector);
    if (!element || current === element) return;
    current = element;
    const controller = new AbortController();
    document.addEventListener('astro:before-swap', () => {
      controller.abort();
      current = null;
    }, { once: true });
    mount(element, controller.signal);
  }
  mountCurrent();
  document.addEventListener('astro:after-swap', mountCurrent);
}
