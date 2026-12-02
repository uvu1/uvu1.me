import { routes } from '../lib/site.js';
import { hasModifierKey } from './pageEffects';
import { onPageElement } from './onPageElement';

const selector = '[data-article-return]';

document.addEventListener('astro:before-swap', event => {
  const link = event.newDocument.querySelector<HTMLAnchorElement>(selector);
  if (!link || event.navigationType === 'traverse') return;
  const fromHome = event.from.pathname === routes.home;
  link.dataset.returnSource = fromHome ? (event.navigationType === 'push' ? 'history' : 'home') : 'articles';
});

onPageElement<HTMLAnchorElement>(selector, (link, signal) => {
  const referrer = document.referrer ? new URL(document.referrer) : undefined;
  const source = link.dataset.returnSource ?? history.state?.articleReturnSource
    ?? (referrer?.origin === location.origin && referrer.pathname === routes.home ? 'home' : 'articles');
  history.replaceState({ ...history.state, articleReturnSource: source }, '');
  if (source !== 'home' && source !== 'history') return;

  link.href = routes.home;
  link.textContent = '← Home';
  if (source === 'history') link.addEventListener('click', event => {
    if (event.button !== 0 || hasModifierKey(event)) return;
    event.preventDefault();
    history.back();
  }, { signal });
});
