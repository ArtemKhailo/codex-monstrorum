// Routing: which function answers which "METHOD /path".
// Paths may contain parameters, e.g. "/api/comments/:id" matches "/api/comments/42" → params.id = "42".
// Pages (HTML rendered by React on the server) are here; the REST API is in api.js.

import { parseCookies, readForm, sendHtml, redirect, safeNext, isSameOrigin, sendJson } from './http.js';
import { chooseTheme, greeting } from './theme.js';
import { getMonster, getMonsterOfTheDay } from './monsters.js';
import {
  attemptLogin, register, startSession, endSession, checkComment, publicUser, SESSION_COOKIE, tokenHash,
  COMMENTS_PER_PAGE, INDEX_RE,
} from './accounts.js';
import { createApiRoutes } from './api.js';
import { toErrorPayload } from '../src/api/dndApi.js';

const DEFAULT_POPULAR = ['adult-red-dragon', 'lich', 'owlbear', 'mimic'];

// Addresses that belong to the React Router app (src/main.jsx): the server sends the same shell for all of them
const SPA_PREFIXES = ['/bestiary', '/workshop', '/characters', '/guide', '/about', '/profile', '/admin'];
const isSpaPath = (pathname) => SPA_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

/** "/api/comments/:id" → a regular expression and the list of parameter names */
function compile(pattern) {
  const names = [];
  const source = pattern
    .split('/')
    .map((part) => {
      if (!part.startsWith(':')) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(part.slice(1));
      return '([^/]+)';
    })
    .join('/');
  return { regex: new RegExp(`^${source}$`), names };
}

export function createRouter({ db, renderer, spaTemplate, fallback, uploads, dataDir }) {
  /* ---------- helpers ---------- */

  async function render(ctx, status, page, props = {}) {
    const { renderPage } = await renderer();
    const html = renderPage(page, { user: ctx.user, theme: ctx.theme, path: ctx.url.pathname + ctx.url.search, ...props });
    sendHtml(ctx.res, status, html, ctx.headers);
  }

  const loginUrl = (next) => `/login.html?next=${encodeURIComponent(next)}`;

  /* ---------- pages ---------- */

  async function home(ctx) {
    // Popular monsters = the most discussed ones in OUR database; topped up with defaults
    const fromDb = db.popularMonsters(4);
    const indexes = [...fromDb.map((row) => row.monster_index), ...DEFAULT_POPULAR]
      .filter((index, i, all) => all.indexOf(index) === i)
      .slice(0, 4);
    const [motd, ...popularResults] = await Promise.allSettled([
      getMonsterOfTheDay(),
      ...indexes.map((index) => getMonster(index)),
    ]);

    const popular = indexes.map((index, i) => {
      const stats = fromDb.find((row) => row.monster_index === index);
      const result = popularResults[i];
      return {
        index,
        monster: result.status === 'fulfilled' ? result.value : null,
        name: stats?.monster_name ?? index,
        votes: stats?.votes ?? 0,
        average: stats?.average ?? null,
      };
    });

    await render(ctx, 200, 'home', {
      greeting: greeting(),
      welcome: ctx.url.searchParams.get('welcome') === '1',
      motd: motd.status === 'fulfilled' ? { monster: motd.value } : { error: toErrorPayload(motd.reason) },
      popular,
      latest: db.latestComments(3),
      community: db.listHomebrew({ status: 'approved', limit: 3 }),
    });
  }

  async function monsterPage(ctx, { status = 200, form = {}, formError = null } = {}) {
    const index = ctx.url.searchParams.get('index') || 'adult-red-dragon';
    if (!INDEX_RE.test(index)) return render(ctx, 400, 'error', { code: 400, title: 'Bad request', message: 'A monster index may contain only lowercase letters, digits and hyphens.' });

    let monster;
    try {
      monster = await getMonster(index);
    } catch (error) {
      const payload = toErrorPayload(error);
      return payload.kind === 'not-found'
        ? render(ctx, 404, 'error', { code: 404, title: 'No such monster', message: `The bestiary has no monster called “${index}”.` })
        : render(ctx, 502, 'error', { code: 502, title: 'The D&D API did not answer', error: payload, retry: ctx.url.pathname + ctx.url.search });
    }

    // GET ?page=N → which portion of comments the server reads from the database
    const summary = db.commentSummary(index);
    const totalPages = Math.max(1, Math.ceil(summary.n / COMMENTS_PER_PAGE));
    const requested = Number.parseInt(ctx.url.searchParams.get('page') ?? '1', 10);
    const page = Math.min(Math.max(Number.isFinite(requested) ? requested : 1, 1), totalPages);

    await render(ctx, status, 'monster', {
      monster,
      comments: db.commentsPage(index, COMMENTS_PER_PAGE, (page - 1) * COMMENTS_PER_PAGE),
      page,
      totalPages,
      summary,
      posted: ctx.url.searchParams.get('posted') === '1',
      form,
      formError,
    });
  }

  async function addComment(ctx) {
    const index = ctx.url.searchParams.get('index') || 'adult-red-dragon';
    const back = `/monster.html?index=${encodeURIComponent(index)}`;
    if (!ctx.user) return redirect(ctx.res, loginUrl(`${back}#comments`));
    if (!INDEX_RE.test(index)) return redirect(ctx.res, '/');

    const form = await readForm(ctx.req);
    const checked = checkComment(form);
    if (checked.error) return monsterPage(ctx, { status: 422, form: { body: form.body, rating: form.rating }, formError: checked.error });

    let monster;
    try { monster = await getMonster(index); } catch { return redirect(ctx.res, back); }

    db.addComment({ monsterIndex: index, monsterName: monster.name, userId: ctx.user.id, ...checked });
    return redirect(ctx.res, `${back}&posted=1#comments`);
  }

  async function loginPage(ctx) {
    if (ctx.user) return redirect(ctx.res, '/profile'); // already logged in (as planned in Lab 1)
    await render(ctx, 200, 'login', { next: safeNext(ctx.url.searchParams.get('next')), values: {} });
  }

  async function login(ctx) {
    const form = await readForm(ctx.req);
    const next = safeNext(form.next);
    const result = await attemptLogin(db, ctx.req, form);
    if (!result.user) {
      return render(ctx, result.status, 'login', { next, values: { username: String(form.username ?? '').trim() }, fieldErrors: result.fieldErrors, error: result.error });
    }
    startSession(db, ctx, result.user.id);
    return redirect(ctx.res, next, ctx.headers);
  }

  async function signupPage(ctx) {
    if (ctx.user) return redirect(ctx.res, '/profile');
    await render(ctx, 200, 'signup', { values: { role: 'both' } });
  }

  async function signup(ctx) {
    const form = await readForm(ctx.req);
    const result = await register(db, form);
    if (!result.user) return render(ctx, 422, 'signup', { values: result.values, fieldErrors: result.fieldErrors, error: result.error });
    startSession(db, ctx, result.user.id);
    return redirect(ctx.res, '/?welcome=1', ctx.headers);
  }

  async function logout(ctx) {
    const form = await readForm(ctx.req);
    endSession(db, ctx);
    return redirect(ctx.res, safeNext(form.next), ctx.headers);
  }

  /** The React Router app: one HTML shell; the theme and the current user are put into it by the server. */
  async function spa(ctx) {
    const template = await spaTemplate(ctx.url.pathname);
    const session = JSON.stringify({ user: ctx.user }).replace(/</g, '\\u003c');
    const html = template
      .replace('<html lang="en">', `<html lang="en" data-theme="${ctx.theme.name}">`)
      .replace('<!--ssr-session-->', `<script type="application/json" id="session-data">${session}</script>`);
    sendHtml(ctx.res, 200, html, ctx.headers);
  }

  // Old address of the bestiary (Labs 2–5) → the new one, keeping ?q=
  const oldBestiary = (ctx) => redirect(ctx.res, `/bestiary${ctx.url.search}`, { 'Cache-Control': 'no-store' });

  /* ---------- the route table ---------- */

  const pageRoutes = [
    ['GET', '/', home],
    ['GET', '/index.html', home],
    ['GET', '/monster.html', (ctx) => monsterPage(ctx)],
    ['POST', '/monster.html', addComment],
    ['GET', '/login.html', loginPage],
    ['POST', '/login.html', login],
    ['GET', '/signup.html', signupPage],
    ['POST', '/signup.html', signup],
    ['POST', '/logout', logout],
    ['GET', '/bestiary.html', oldBestiary],
    ['GET', '/bestiary-live.html', oldBestiary],
  ];

  const table = [...pageRoutes, ...createApiRoutes({ db, renderer, uploads, dataDir })]
    .map(([method, pattern, handler]) => ({ method, handler, ...compile(pattern) }));

  function match(method, pathname) {
    for (const route of table) {
      if (route.method !== method) continue;
      const found = route.regex.exec(pathname);
      if (found) {
        const params = {};
        route.names.forEach((name, i) => { params[name] = decodeURIComponent(found[i + 1]); });
        return { handler: route.handler, params };
      }
    }
    if (method === 'GET' && isSpaPath(pathname)) return { handler: spa, params: {} };
    return null;
  }

  function makeContext(req, res, url, params = {}) {
    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE] ?? null;
    return {
      req, res, url, params, cookies, sessionToken,
      user: sessionToken ? publicUser(db.sessionUser(tokenHash(sessionToken))) : null,
      theme: chooseTheme(cookies),
      headers: {},
    };
  }

  async function notFound(req, res, url) {
    if (url.pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: { code: 'not-found', message: `No API endpoint ${req.method} ${url.pathname}.` } });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendHtml(res, 405, 'Method not allowed');
    const ctx = makeContext(req, res, url);
    await render(ctx, 404, 'error', { code: 404, title: 'Page not found', message: `There is nothing at ${url.pathname}.` });
  }

  return async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const found = match(req.method, url.pathname);
    if (!found) return fallback(req, res, () => notFound(req, res, url));

    const ctx = makeContext(req, res, url, found.params);
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOrigin(req)) {
        return url.pathname.startsWith('/api/')
          ? sendJson(res, 403, { error: { code: 'forbidden', message: 'Requests from other sites are not accepted.' } })
          : sendHtml(res, 403, 'Forbidden: the form was sent from another site.');
      }
      await found.handler(ctx);
    } catch (error) {
      console.error(error);
      if (res.headersSent) return res.end();
      if (url.pathname.startsWith('/api/')) {
        const code = { 413: 'payload-too-large' }[error.status] ?? 'server';
        return sendJson(res, error.status ?? 500, { error: { code, message: error.status ? error.message : 'Something broke on the server.' } });
      }
      if (error.status === 413) return sendHtml(res, 413, 'Request body is too large.');
      await render(ctx, 500, 'error', { code: 500, title: 'Something broke on the server', message: 'The error was written to the server console.' });
    }
  };
}
