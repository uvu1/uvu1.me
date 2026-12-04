(() => {
  const key = 'theme';
  const root = document.documentElement;
  let theme;
  try { theme = localStorage.getItem(key); } catch {}
  function applyTheme(root, value) {
    root.dataset.theme = value;
    root.classList.toggle('dark', value === 'dark');
  }
  applyTheme(root, theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  document.addEventListener('astro:before-swap', event => {
    applyTheme(event.newDocument.documentElement, root.dataset.theme);
  });
  document.addEventListener('site:toggle-theme', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(root, next);
    try { localStorage.setItem(key, next); } catch {}
  });
})();
