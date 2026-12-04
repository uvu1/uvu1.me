(() => {
  const key = 'theme';
  const root = document.documentElement;
  let theme;
  try { theme = localStorage.getItem(key); } catch {}
  function applyTheme(value) {
    root.dataset.theme = value;
    root.classList.toggle('dark', value === 'dark');
  }
  applyTheme(theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  document.addEventListener('site:toggle-theme', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(key, next); } catch {}
  });
})();
