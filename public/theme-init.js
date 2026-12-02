(() => {
  const key = 'theme';
  const root = document.documentElement;
  let theme;
  try { theme = localStorage.getItem(key); } catch {}
  root.dataset.theme = theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.addEventListener('site:toggle-theme', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem(key, next); } catch {}
  });
})();
