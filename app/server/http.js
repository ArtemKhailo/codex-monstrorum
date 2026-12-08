// Small helpers on top of Node's built-in http module:
// reading cookies and request bodies, sending pages, JSON and redirects, serving files.

import fs from 'node:fs';
import path from 'node:path';

/** "a=1; theme=night" → { a: '1', theme: 'night' } */
export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    try { cookies[name] = decodeURIComponent(value); } catch { cookies[name] = value; }
  }
  return cookies;
}

/** Builds a Set-Cookie header value. */
export function serializeCookie(name, value, { maxAge, httpOnly = true, secure = false, sameSite = 'Lax', path: cookiePath = '/' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath}`, `SameSite=${sameSite}`];
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Whole request body as text; refuses bodies over `limit` bytes.
 * 256 KB: a full stat block (30 entries × 2000 characters) or a long backstory fits even in Cyrillic (2 bytes a letter).
 */
export function readBody(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooBig = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (tooBig) {
        if (size > limit * 16) req.destroy(); // the rest is thrown away so the 413 answer arrives; huge bodies are cut off
        return;
      }
      if (size > limit) {
        tooBig = true;
        chunks.length = 0;
        reject(Object.assign(new Error('Request body is too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** POST data of an HTML form (application/x-www-form-urlencoded) or of fetch() with JSON. */
export async function readForm(req) {
  const text = await readBody(req);
  const type = req.headers['content-type'] ?? '';
  if (type.includes('application/json')) {
    try { return JSON.parse(text); } catch { return {}; }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

export function sendHtml(res, status, html, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers });
  res.end(html);
}

export function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers });
  res.end(JSON.stringify(data));
}

/** 303 See Other: after a POST the browser loads the next page with GET (Post/Redirect/Get). */
export function redirect(res, location, headers = {}) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store', ...headers });
  res.end();
}

/** Allows only local paths like "/monster.html?index=lich", never "//evil.com" or "https://…". */
export function safeNext(value, fallback = '/') {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : fallback;
}

/** The request came over HTTPS (directly or through a tunnel / proxy). */
export function isHttps(req) {
  return Boolean(req.socket.encrypted) || req.headers['x-forwarded-proto'] === 'https';
}

export function clientIp(req) {
  return (req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
}

/**
 * A form posted from another site must not be accepted (CSRF protection together with SameSite cookies):
 * if the browser sent an Origin header, its host must be ours.
 */
export function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin || origin === 'null') return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

/** Production mode: serves a built file from `root` (with protection against "../" in the path). */
export function serveStatic(root, pathname, res) {
  let filePath;
  try { filePath = path.join(root, decodeURIComponent(pathname)); } catch { return false; }
  if (!filePath.startsWith(root + path.sep)) return false;
  let stat;
  try { stat = fs.statSync(filePath); } catch { return false; }
  if (!stat.isFile()) return false;
  const ext = path.extname(filePath).toLowerCase();
  const longCache = pathname.startsWith('/assets/'); // Vite puts a hash into these names
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': longCache ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}
