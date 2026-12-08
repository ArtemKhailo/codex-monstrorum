'use strict';
/* =====================================================================
   Codex Monstrorum — remember the night theme.
   Lab 3: the page is a plain file → the switch position is kept in localStorage.
   Lab 5: the page comes from our server (<html data-theme="…">) → the choice is
          kept in a cookie, so the server can read it and send the next page
          already in the right colours (and choose by the clock if there is no cookie).
   ===================================================================== */

const THEME_KEY = 'codex-monstrorum:theme-switch';
const themeSwitch = document.getElementById('theme-toggle');
const root = document.documentElement;

if (root.dataset.theme) {
  // Server mode: the server already set the switch; just remember a new choice for a year.
  // The listener is on the document, so it also works for the switch that React draws later (Lab 6).
  document.addEventListener('change', (event) => {
    if (event.target.id !== 'theme-toggle') return;
    const theme = event.target.checked ? 'night' : 'day';
    document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    root.dataset.theme = theme;
  });
} else {
  // File mode (Lab 3): localStorage can be unavailable — then the switch simply isn't remembered
  const readSavedTheme = () => {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  };
  const saveTheme = (value) => {
    try { localStorage.setItem(THEME_KEY, value); } catch { /* not critical */ }
  };
  themeSwitch.checked = readSavedTheme() === 'on';
  themeSwitch.addEventListener('change', () => saveTheme(themeSwitch.checked ? 'on' : 'off'));
}
