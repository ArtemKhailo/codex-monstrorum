'use strict';
/* =====================================================================
   Codex Monstrorum — Lab 3: remember the night theme between pages.
   The theme itself is pure CSS (:has(#theme-toggle:checked)); this script
   only saves the switch position in localStorage and restores it.
   ===================================================================== */

const THEME_KEY = 'codex-monstrorum:theme-switch';
const themeSwitch = document.getElementById('theme-toggle');

// localStorage can be unavailable (private mode, strict settings) — then the switch simply isn't remembered
function readSavedTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}
function saveTheme(value) {
  try { localStorage.setItem(THEME_KEY, value); } catch { /* not critical */ }
}

themeSwitch.checked = readSavedTheme() === 'on';
themeSwitch.addEventListener('change', () => saveTheme(themeSwitch.checked ? 'on' : 'off'));
