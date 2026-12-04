import { onPageElement } from './onPageElement';
import { disconnectOnAbort, reducedMotionPreference } from './pageEffects';

const reducedMotion = reducedMotionPreference();
const sharedArticle = '[data-shared-article]';
const articleReader = '.reader[data-article-id]';
const articlePart = '[data-article-part]';
let transitionCount = 0;

// Give only the matching card and detail elements names before the old page is captured.
document.addEventListener('astro:before-preparation', event => {
  const load = event.loader;
  event.loader = async () => {
    await load();
    if (event.signal.aborted || event.defaultPrevented) return;
    if (reducedMotion.matches || !document.startViewTransition) return;

    if (event.info?.fromSiteMenu) {
      const menu = document.querySelector('#site-menu[open]');
      if (menu) {
        menu.setAttribute('data-menu-leaving', '');
        event.signal.addEventListener('abort', () => menu.removeAttribute('data-menu-leaving'), { once: true });
      }
    }

    const incoming = event.newDocument;
    const incomingReader = incoming.querySelector<HTMLElement>(articleReader);
    const reader = incomingReader ?? document.querySelector<HTMLElement>(articleReader);
    if (!reader) return;

    const listing = incomingReader ? document : incoming;
    const card = listing.querySelector<HTMLElement>(`.entry[data-article-id="${CSS.escape(reader.dataset.articleId!)}"]`);
    if (!card) return;

    const source = event.sourceElement;
    if (incomingReader && source && !card.querySelector('.entry-title')?.contains(source)) return;

    const transitionId = ++transitionCount;
    const marked = new Map<HTMLElement, string>();
    const cardParts = [...card.querySelectorAll<HTMLElement>(articlePart)];
    for (const [index, part] of [...reader.querySelectorAll<HTMLElement>(articlePart)].entries()) {
      const match = cardParts.findIndex(candidate => candidate.dataset.articlePart === part.dataset.articlePart);
      if (match < 0) continue;
      const [cardPart] = cardParts.splice(match, 1);
      const name = `article-${transitionId}-${index}`;
      for (const element of [part, cardPart]) {
        element.dataset.sharedArticle = '';
        element.style.viewTransitionName = name;
        marked.set(element, name);
      }
    }

    function clear() {
      for (const [element, name] of marked) {
        if (element.style.viewTransitionName !== name) continue;
        delete element.dataset.sharedArticle;
        element.style.viewTransitionName = '';
      }
    }
    document.addEventListener('astro:before-swap', swap => {
      event.signal.removeEventListener('abort', clear);
      void swap.viewTransition.finished.then(clear, clear);
    }, { once: true, signal: event.signal });
    event.signal.addEventListener('abort', clear, { once: true });
  };
});

// Animate the live page on back, including when the browser skips its snapshot transition.
document.addEventListener('astro:before-swap', event => {
  if (event.direction !== 'back' || event.newDocument.querySelector(sharedArticle)) return;
  event.viewTransition.ready.catch(() => {});
  event.viewTransition.skipTransition();
});

onPageElement('main', (main, signal) => {
  if (reducedMotion.matches) return;
  const returning = document.documentElement.dataset.astroTransition === 'back';
  if (returning && !main.querySelector(sharedArticle)) main.classList.add('history-return');
  function enter(element: HTMLElement, index: number) {
    element.style.setProperty('--enter-index', String(Math.min(index, 4)));
    element.classList.add('entering');
  }
  const initial = new WeakSet<Element>();
  const observer = new IntersectionObserver(entries => {
    let index = 0;
    for (const entry of entries) {
      const first = !initial.has(entry.target);
      initial.add(entry.target);
      if (!entry.isIntersecting && !(first && entry.boundingClientRect.bottom <= 0)) continue;
      observer.unobserve(entry.target);
      if (entry.isIntersecting && !(first && returning)) enter(entry.target as HTMLElement, index++);
    }
  });
  disconnectOnAbort(observer, signal);
  for (const element of main.querySelectorAll<HTMLElement>('[data-enter]')) {
    if (!element.matches(sharedArticle)) observer.observe(element);
  }
});
