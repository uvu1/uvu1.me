import { onPageElement } from './onPageElement';

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const sharedTitle = 'data-shared-title';

// Choose just the matching pair before the browser captures the outgoing page.
document.addEventListener('astro:before-preparation', event => {
  const load = event.loader;
  event.loader = async () => {
    await load();
    if (event.signal.aborted || event.defaultPrevented) return;
    document.querySelector(`[${sharedTitle}]`)?.removeAttribute(sharedTitle);
    if (!motion.matches || !document.startViewTransition) return;

    const incoming = event.newDocument;
    const heading = 'h1[data-article-title]';
    const detail = incoming.querySelector<HTMLElement>(heading) ?? document.querySelector<HTMLElement>(heading);
    if (!detail) return;
    const selector = `[data-article-title="${CSS.escape(detail.dataset.articleTitle!)}"]`;
    const otherPage = detail.ownerDocument === incoming ? document : incoming;
    const clicked = event.sourceElement?.closest('a');
    const match = clicked?.matches(selector) ? clicked : otherPage.querySelector(selector);
    if (!match || match.matches(heading)) return;
    detail.setAttribute(sharedTitle, '');
    match.setAttribute(sharedTitle, '');
  };
});

// Animate the live page on back, including when the browser skips its snapshot transition.
document.addEventListener('astro:before-swap', event => {
  if (event.direction !== 'back') return;
  event.viewTransition.ready.catch(() => {});
  event.viewTransition.skipTransition();
});

onPageElement('main', (main, signal) => {
  if (!motion.matches) return;
  const returning = document.documentElement.dataset.astroTransition === 'back';
  if (returning) main.classList.add('history-return');
  function enter(element: HTMLElement, index: number) {
    if (element.hasAttribute(sharedTitle)) return;
    element.style.setProperty('--enter-index', String(Math.min(index, 4)));
    element.classList.add('entering');
  }
  const observer = new IntersectionObserver(entries => {
    let index = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      enter(entry.target as HTMLElement, index++);
    }
  });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  let index = 0;
  for (const element of main.querySelectorAll<HTMLElement>('[data-enter]')) {
    const { top, bottom } = element.getBoundingClientRect();
    if (bottom <= 0) continue;
    if (top >= innerHeight) observer.observe(element);
    else if (!returning) enter(element, index++);
  }
});
