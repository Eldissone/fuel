/**
 * theme.js — Dark/Light mode toggle.
 */
function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('fuel_theme', dark ? 'dark' : 'light');
}

function applyTheme() {
  const saved = localStorage.getItem('fuel_theme');
  if (saved === 'dark') document.documentElement.classList.add('dark');
}

// Aplicar imediatamente ao carregar
applyTheme();

window.toggleTheme = toggleTheme;
