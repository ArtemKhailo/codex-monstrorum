// What the server answers to every address. Pages are rendered by React on the server (src/server/render.jsx).

import {
  parseCookies, serializeCookie, readForm, sendHtml, sendJson, redirect,
  safeNext, isHttps, clientIp, isSameOrigin,
} from './http.js';
import {
  hashPassword, verifyPassword, newSessionToken, tokenHash, SESSION_COOKIE, SESSION_DAYS,
  loginBlockedFor, rememberFailure, forgetFailures, USERNAME_RE, EMAIL_RE, MIN_PASSWORD, ROLES,
} from './security.js';
import { chooseTheme, greeting } from './theme.js';
import { getMonster, getMonsterOfTheDay } from './monsters.js';
import { toErrorPayload } from '../src/api/dndApi.js';

const COMMENTS_PER_PAGE = 5;
const MAX_COMMENT = 1000;
const DEFAULT_POPULAR = ['adult-red-dragon', 'lich', 'owlbear', 'mimic'];
const INDEX_RE = /^[a-z0-9-]{1,80}$/;

// verifyPassword is also run for unknown usernames, so the answer time does not tell which names exist
const DUMMY_HASH_PROMISE = hashPassword('not-a-real-password');

export function createRouter({ db, renderer, bestiaryTemplate, fallback }) {
  /* ---------- helpers ---------- */

  async function render(ctx, status, page, props = {}) {
    const { renderPage } = await renderer();
    const html = renderPage(page, { user: ctx.user, theme: ctx.theme, path: ctx.url.pathname + ctx.url.search, ...props });
    sendHtml(ctx.res, status, html, ctx.headers);
  }

  function startSession(ctx, userId) {
    const token = newSessionToken();
    db.createSession(tokenHash(token), userId, Date.now() + SESSION_DAYS * 86_400_000);
    ctx.headers['Set-Cookie'] = serializeCookie(SESSION_COOKIE, token, {
      maxAge: SESSION_DAYS * 86_400, httpOnly: true, sameSite: 'Lax', secure: isHttps(ctx.req),
    });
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
    const body = String(form.body ?? '').trim();
    const rating = Number.parseInt(form.rating, 10);

    let formError = null;
    if (!(rating >= 1 && rating <= 5)) formError = 'Choose a rating from 1 to 5 stars.';
    else if (body.length === 0) formError = 'Write a few words about the monster.';
    else if (body.length > MAX_COMMENT) formError = `The comment is too long: ${body.length} of ${MAX_COMMENT} characters.`;
    if (formError) return monsterPage(ctx, { status: 422, form: { body, rating }, formError });

    let monster;
    try { monster = await getMonster(index); } catch { return redirect(ctx.res, back); }

    db.addComment({ monsterIndex: index, monsterName: monster.name, userId: ctx.user.id, rating, body });
    return redirect(ctx.res, `${back}&posted=1#comments`);
  }

  async function loginPage(ctx) {
    const next = safeNext(ctx.url.searchParams.get('next'));
    await render(ctx, 200, 'login', { next, values: {} });
  }

  async function login(ctx) {
    const form = await readForm(ctx.req);
    const username = String(form.username ?? '').trim();
    const password = String(form.password ?? '');
    const next = safeNext(form.next);
    const values = { username };

    const fieldErrors = {};
    if (!USERNAME_RE.test(username)) fieldErrors.username = 'Use 3–20 Latin letters, digits or underscores.';
    if (password === '') fieldErrors.password = 'Enter your password.';
    if (Object.keys(fieldErrors).length) return render(ctx, 422, 'login', { next, values, fieldErrors, error: 'Please fix the highlighted fields.' });

    const key = `${clientIp(ctx.req)}|${username.toLowerCase()}`;
    const minutes = loginBlockedFor(key);
    if (minutes) return render(ctx, 429, 'login', { next, values, error: `Too many failed attempts. Try again in ${minutes} min.` });

    const user = db.findUser(username);
    const ok = await verifyPassword(password, user?.password_hash ?? await DUMMY_HASH_PROMISE);
    if (!user || !ok) {
      rememberFailure(key);
      return render(ctx, 401, 'login', { next, values, error: 'Wrong username or password.' });
    }

    forgetFailures(key);
    startSession(ctx, user.id);
    return redirect(ctx.res, next, ctx.headers);
  }

  async function signupPage(ctx) {
    await render(ctx, 200, 'signup', { values: { role: 'both' } });
  }

  async function signup(ctx) {
    const form = await readForm(ctx.req);
    const values = {
      username: String(form.username ?? '').trim(),
      email: String(form.email ?? '').trim(),
      role: ROLES.includes(form.role) ? form.role : 'both',
    };
    const password = String(form.password ?? '');
    const repeat = String(form.password_repeat ?? '');

    // The browser already checked all of this (Lab 3), but the server never trusts the browser
    const fieldErrors = {};
    if (!USERNAME_RE.test(values.username)) fieldErrors.username = 'Use 3–20 Latin letters, digits or underscores.';
    else if (db.findUser(values.username)) fieldErrors.username = 'This username is already taken.';
    if (!EMAIL_RE.test(values.email) || values.email.length > 200) fieldErrors.email = 'Enter an e-mail like name@example.com.';
    else if (db.emailTaken(values.email)) fieldErrors.email = 'An account with this e-mail already exists.';
    if (password.length < MIN_PASSWORD || password.length > 200) fieldErrors.password = `At least ${MIN_PASSWORD} characters.`;
    if (repeat !== password) fieldErrors.password_repeat = 'Passwords do not match.';

    if (Object.keys(fieldErrors).length) {
      return render(ctx, 422, 'signup', { values, fieldErrors, error: 'Please fix the highlighted fields.' });
    }

    const userId = db.createUser({ ...values, passwordHash: await hashPassword(password) });
    startSession(ctx, userId);
    return redirect(ctx.res, '/?welcome=1', ctx.headers);
  }

  async function logout(ctx) {
    const form = await readForm(ctx.req);
    if (ctx.sessionToken) db.deleteSession(tokenHash(ctx.sessionToken));
    ctx.headers['Set-Cookie'] = serializeCookie(SESSION_COOKIE, '', { maxAge: 0, httpOnly: true, secure: isHttps(ctx.req) });
    return redirect(ctx.res, safeNext(form.next), ctx.headers);
  }

  async function bestiary(ctx) {
    const { renderHeader } = await renderer();
    const template = await bestiaryTemplate(ctx.url.pathname);
    const html = template
      .replace('<html lang="en">', `<html lang="en" data-theme="${ctx.theme.name}">`)
      .replace('<!--ssr-header-->', renderHeader({ user: ctx.user, theme: ctx.theme, current: 'bestiary', path: ctx.url.pathname + ctx.url.search }));
    sendHtml(ctx.res, 200, html, ctx.headers);
  }

  /* ---------- small JSON API ---------- */

  function usernameAvailable(ctx) {
    const username = String(ctx.url.searchParams.get('username') ?? '').trim();
    const valid = USERNAME_RE.test(username);
    sendJson(ctx.res, 200, { username, valid, available: valid && !db.findUser(username) });
  }

  function me(ctx) {
    sendJson(ctx.res, 200, { user: ctx.user ? { username: ctx.user.username, role: ctx.user.role } : null });
  }

  /* ---------- the route table ---------- */

  const routes = {
    'GET /': home,
    'GET /index.html': home,
    'GET /monster.html': (ctx) => monsterPage(ctx),
    'POST /monster.html': addComment,
    'GET /login.html': loginPage,
    'POST /login.html': login,
    'GET /signup.html': signupPage,
    'POST /signup.html': signup,
    'POST /logout': logout,
    'GET /bestiary.html': bestiary,
    'GET /bestiary-live.html': bestiary,
    'GET /api/username-available': usernameAvailable,
    'GET /api/me': me,
  };

  return async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) return fallback(req, res, () => notFound(req, res, url));

    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE] ?? null;
    const ctx = {
      req, res, url, cookies, sessionToken,
      user: sessionToken ? db.sessionUser(tokenHash(sessionToken)) : null,
      theme: chooseTheme(cookies),
      headers: {},
    };

    try {
      if (req.method === 'POST' && !isSameOrigin(req)) {
        return sendHtml(res, 403, 'Forbidden: the form was sent from another site.');
      }
      await route(ctx);
    } catch (error) {
      console.error(error);
      if (res.headersSent) return res.end();
      if (error.status === 413) return sendHtml(res, 413, 'Request body is too large.');
      await render(ctx, 500, 'error', { code: 500, title: 'Something broke on the server', message: 'The error was written to the server console.' });
    }
  };

  async function notFound(req, res, url) {
    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE];
    const ctx = { req, res, url, headers: {}, theme: chooseTheme(cookies), user: sessionToken ? db.sessionUser(tokenHash(sessionToken)) : null };
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendHtml(res, 405, 'Method not allowed');
    await render(ctx, 404, 'error', { code: 404, title: 'Page not found', message: `There is nothing at ${url.pathname}.` });
  }
}
