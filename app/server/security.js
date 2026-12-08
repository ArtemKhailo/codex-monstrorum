// Passwords, sessions and protection against password guessing.
// Only Node's built-in crypto module is used.

import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

/* ---------- Passwords ----------
   A password is never stored. We store "scrypt$<salt>$<hash>":
   - salt: 16 random bytes, different for every user, so equal passwords give different hashes;
   - scrypt: a deliberately slow key-derivation function, so guessing millions of passwords is expensive. */

const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltText, hashText] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, 'base64');
  const actual = await scryptAsync(password, Buffer.from(saltText, 'base64'), expected.length, SCRYPT_OPTIONS);
  // compares in constant time, so the answer time does not reveal how many bytes matched
  return timingSafeEqual(actual, expected);
}

/* ---------- Sessions ----------
   After login the browser gets a random token in an HttpOnly cookie (JavaScript on the page cannot read it).
   The database keeps only the SHA-256 of the token: a stolen database does not give working cookies. */

export const SESSION_COOKIE = 'sid';
export const SESSION_DAYS = 7;

export const newSessionToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

/* ---------- Login attempts ----------
   5 wrong passwords for the same name from the same address → a 15-minute pause. */

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map(); // "ip|username" → { count, since }

export function loginBlockedFor(key, now = Date.now()) {
  const entry = failures.get(key);
  if (!entry || now - entry.since > WINDOW_MS) return 0;
  return entry.count >= MAX_FAILURES ? Math.ceil((entry.since + WINDOW_MS - now) / 60000) : 0;
}

export function rememberFailure(key, now = Date.now()) {
  const entry = failures.get(key);
  if (!entry || now - entry.since > WINDOW_MS) failures.set(key, { count: 1, since: now });
  else entry.count += 1;
}

export const forgetFailures = (key) => failures.delete(key);

/* ---------- Validation (the same rules as in the browser, Lab 3) ---------- */

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;
export const ROLES = ['dm', 'player', 'both'];
