// Day or night design, decided on the server before the page is sent:
// 1) the "theme" cookie, if the user has ever pressed the ☾ switch;
// 2) otherwise the server's clock: from 20:00 to 06:59 the page comes dark.

export const NIGHT_FROM = 20;
export const NIGHT_UNTIL = 7;

export function chooseTheme(cookies, now = new Date()) {
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (cookies.theme === 'night' || cookies.theme === 'day') {
    return { name: cookies.theme, reason: 'cookie', time };
  }
  const hour = now.getHours();
  const night = hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
  return { name: night ? 'night' : 'day', reason: 'clock', time };
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
