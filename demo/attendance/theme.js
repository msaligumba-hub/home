// Light/dark and accent colour, kept on this computer. Loaded in <head> so the page never flashes the wrong theme.
function applyTheme() {
  const m = localStorage.getItem('mode') || 'auto', a = localStorage.getItem('accent') || 'blue';
  const dark = m === 'dark' || (m === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.mode = dark ? 'dark' : 'light';
  document.documentElement.dataset.accent = a;
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
