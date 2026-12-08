// Business rules shared by the HTML forms (Lab 5) and the REST API (Lab 6):
// logging in, registering, and checking what users send.

import {
  hashPassword, verifyPassword, newSessionToken, tokenHash, SESSION_COOKIE, SESSION_DAYS,
  loginBlockedFor, rememberFailure, forgetFailures, USERNAME_RE, EMAIL_RE, MIN_PASSWORD, ROLES,
} from './security.js';
import { serializeCookie, isHttps, clientIp } from './http.js';
import { CR_VALUES } from '../src/api/dndApi.js';
import {
  ABILITY_KEYS as STAT_KEYS, SPEED_MODES, FEATURE_LISTS, TEXT_FIELDS, HIT_DICE_RE, EMPTY_DETAILS, MAX_ENTRIES, MAX_HIT_POINTS,
} from '../src/utils/statblock.js';

// verifyPassword also runs for unknown usernames, so the answer time does not tell which names exist
const DUMMY_HASH = hashPassword('not-a-real-password');

/** The user object pages and the API work with (never contains the password hash). */
export const publicUser = (row) => (row
  ? {
    id: row.id,
    username: row.username,
    role: row.role,
    isAdmin: Boolean(row.is_admin),
    avatar: row.avatar ? `/uploads/${row.avatar}` : null,
  }
  : null);

/** → { user } or { status, error, fieldErrors } */
export async function attemptLogin(db, req, { username = '', password = '' }) {
  username = String(username).trim();
  password = String(password);
  const fieldErrors = {};
  if (!USERNAME_RE.test(username)) fieldErrors.username = 'Use 3–20 Latin letters, digits or underscores.';
  if (password === '') fieldErrors.password = 'Enter your password.';
  if (Object.keys(fieldErrors).length) return { status: 422, error: 'Please fix the highlighted fields.', fieldErrors };

  const key = `${clientIp(req)}|${username.toLowerCase()}`;
  const minutes = loginBlockedFor(key);
  if (minutes) return { status: 429, error: `Too many failed attempts. Try again in ${minutes} min.` };

  const user = db.findUser(username);
  const ok = await verifyPassword(password, user?.password_hash ?? await DUMMY_HASH);
  if (!user || !ok) {
    rememberFailure(key);
    return { status: 401, error: 'Wrong username or password.' };
  }
  forgetFailures(key);
  // told only after the right password, so it does not reveal anything to a stranger
  if (user.is_blocked) return { status: 403, error: 'This account is blocked by an administrator.' };
  return { user: publicUser(user) };
}

/** → { user } or { status: 422, error, fieldErrors, values } */
export async function register(db, form) {
  const values = {
    username: String(form.username ?? '').trim(),
    email: String(form.email ?? '').trim(),
    role: ROLES.includes(form.role) ? form.role : 'both',
  };
  const password = String(form.password ?? '');
  const repeat = form.password_repeat === undefined ? password : String(form.password_repeat);

  // The browser already checked all of this (Lab 3), but the server never trusts the browser
  const fieldErrors = {};
  if (!USERNAME_RE.test(values.username)) fieldErrors.username = 'Use 3–20 Latin letters, digits or underscores.';
  else if (db.findUser(values.username)) fieldErrors.username = 'This username is already taken.';
  if (!EMAIL_RE.test(values.email) || values.email.length > 200) fieldErrors.email = 'Enter an e-mail like name@example.com.';
  else if (db.emailTaken(values.email)) fieldErrors.email = 'An account with this e-mail already exists.';
  if (password.length < MIN_PASSWORD || password.length > 200) fieldErrors.password = `At least ${MIN_PASSWORD} characters.`;
  if (repeat !== password) fieldErrors.password_repeat = 'Passwords do not match.';

  if (Object.keys(fieldErrors).length) return { status: 422, error: 'Please fix the highlighted fields.', fieldErrors, values };

  const id = db.createUser({ ...values, passwordHash: await hashPassword(password) });
  return { user: publicUser(db.findUserById(id)) };
}

/**
 * Profile: a new username. The current password is asked again, because the username is
 * what people log in with. Wrong passwords count towards the same limit as the login form.
 * → { user } or { status, error, fieldErrors? }
 */
export async function changeUsername(db, req, userId, form) {
  const username = String(form.username ?? '').trim();
  const password = String(form.password ?? '');
  const me = db.findUserById(userId);
  const fieldErrors = {};
  if (!USERNAME_RE.test(username)) fieldErrors.username = 'Use 3–20 Latin letters, digits or underscores.';
  else if (username === me.username) fieldErrors.username = 'This is already your username.';
  else {
    const other = db.findUser(username); // the column is case-insensitive: "Artem" = "artem"
    if (other && other.id !== userId) fieldErrors.username = 'This username is already taken.';
  }
  if (password === '') fieldErrors.password = 'Enter your current password.';
  if (Object.keys(fieldErrors).length) return { status: 422, error: 'Please fix the highlighted fields.', fieldErrors };

  const key = `${clientIp(req)}|${me.username.toLowerCase()}`;
  const minutes = loginBlockedFor(key);
  if (minutes) return { status: 429, error: `Too many failed attempts. Try again in ${minutes} min.` };
  if (!await verifyPassword(password, db.passwordHashOf(userId))) {
    rememberFailure(key);
    return { status: 422, error: 'Please fix the highlighted fields.', fieldErrors: { password: 'Wrong password.' } };
  }
  forgetFailures(key);
  db.setUsername(userId, username);
  return { user: publicUser(db.findUserById(userId)) };
}

/** New session: a row in the database + the HttpOnly cookie in the answer headers. */
export function startSession(db, ctx, userId) {
  const token = newSessionToken();
  db.createSession(tokenHash(token), userId, Date.now() + SESSION_DAYS * 86_400_000);
  ctx.headers['Set-Cookie'] = serializeCookie(SESSION_COOKIE, token, {
    maxAge: SESSION_DAYS * 86_400, httpOnly: true, sameSite: 'Lax', secure: isHttps(ctx.req),
  });
}

export function endSession(db, ctx) {
  if (ctx.sessionToken) db.deleteSession(tokenHash(ctx.sessionToken));
  ctx.headers['Set-Cookie'] = serializeCookie(SESSION_COOKIE, '', { maxAge: 0, httpOnly: true, secure: isHttps(ctx.req) });
}

/* ---------- Comments ---------- */

export const MAX_COMMENT = 1000;
export const COMMENTS_PER_PAGE = 5;
export const INDEX_RE = /^[a-z0-9-]{1,80}$/; // a monster index like "adult-red-dragon"

/** → { rating, body } or { error } */
export function checkComment({ rating, body }) {
  const text = String(body ?? '').trim();
  const stars = Number.parseInt(rating, 10);
  if (!(stars >= 1 && stars <= 5)) return { error: 'Choose a rating from 1 to 5 stars.', field: 'rating' };
  if (text.length === 0) return { error: 'Write a few words about the monster.', field: 'body' };
  if (text.length > MAX_COMMENT) return { error: `The comment is too long: ${text.length} of ${MAX_COMMENT} characters.`, field: 'body' };
  return { rating: stars, body: text };
}

/* ---------- Workshop monsters ---------- */

export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
export const TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend',
  'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'];

/* ---------- Actions with dice (Workshop monsters and characters) ---------- */

// "2d6+3 slashing" or several parts: "2d10+8 piercing; 2d6 fire"
export const DAMAGE_PART_RE = /^\d{1,2}d(4|6|8|10|12|20|100)([+-]\d{1,3})?( [a-z][a-z ]{0,19})?$/;
export const isDamageFormula = (text) => text.split(';').map((part) => part.trim()).every((part) => DAMAGE_PART_RE.test(part));

/** → { actions } or { error } */
export function checkActions(input) {
  if (input === undefined || input === null) return { actions: [] };
  if (!Array.isArray(input) || input.length > MAX_ENTRIES) return { error: `Up to ${MAX_ENTRIES} actions.` };
  const actions = [];
  for (const [i, raw] of input.entries()) {
    const n = i + 1;
    const name = String(raw?.name ?? '').trim();
    const damage = String(raw?.damage ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    const description = String(raw?.description ?? '').trim();
    const bonusText = raw?.attackBonus;
    const attackBonus = bonusText === null || bonusText === undefined || bonusText === '' ? null : Number(bonusText);
    if (name.length < 1 || name.length > 60) return { error: `Action ${n}: the name must be 1–60 characters long.` };
    if (attackBonus !== null && (!Number.isInteger(attackBonus) || attackBonus < -5 || attackBonus > 30)) return { error: `Action ${n}: the attack bonus is a whole number from −5 to +30.` };
    if (damage && !isDamageFormula(damage)) return { error: `Action ${n}: write damage like "2d6+3 slashing" (several parts separated by ";").` };
    if (description.length > 300) return { error: `Action ${n}: the description is longer than 300 characters.` };
    actions.push({ name, attackBonus, damage, description });
  }
  return { actions };
}

/** → { monster } or { fieldErrors } */
export function checkHomebrew(input) {
  const monster = {
    name: String(input.name ?? '').trim(),
    size: String(input.size ?? ''),
    type: String(input.type ?? '').toLowerCase(),
    challenge_rating: Number(input.challenge_rating),
    armor_class: Number(input.armor_class),
    hit_points: Number(input.hit_points),
    description: String(input.description ?? '').trim(),
  };
  const fieldErrors = {};
  if (monster.name.length < 1 || monster.name.length > 60) fieldErrors.name = 'The name must be 1–60 characters long.';
  if (!SIZES.includes(monster.size)) fieldErrors.size = `Size must be one of: ${SIZES.join(', ')}.`;
  if (!TYPES.includes(monster.type)) fieldErrors.type = 'Choose a creature type from the list.';
  if (!CR_VALUES.includes(monster.challenge_rating)) fieldErrors.challenge_rating = 'Challenge rating must be 0, 1/8, 1/4, 1/2 or 1–30.';
  if (!Number.isInteger(monster.armor_class) || monster.armor_class < 1 || monster.armor_class > 30) fieldErrors.armor_class = 'Armor Class is a whole number from 1 to 30.';
  if (!Number.isInteger(monster.hit_points) || monster.hit_points < 1 || monster.hit_points > MAX_HIT_POINTS) fieldErrors.hit_points = `Hit Points is a whole number from 1 to ${MAX_HIT_POINTS}.`;
  if (monster.description.length < 10 || monster.description.length > 5000) fieldErrors.description = 'The description must be 10–5000 characters long.';
  const checked = checkActions(input.actions);
  if (checked.error) fieldErrors.actions = checked.error;
  else monster.actions = checked.actions;
  const details = checkDetails(input.details, fieldErrors);
  monster.details = details;
  const entries = (monster.actions?.length ?? 0) + FEATURE_LISTS.reduce((n, [key]) => n + details[key].length, 0);
  if (entries > MAX_ENTRIES) {
    fieldErrors.actions = `A stat block holds up to ${MAX_ENTRIES} entries in all (actions, traits, reactions and legendary actions together) — now ${entries}.`;
  }
  return Object.keys(fieldErrors).length ? { fieldErrors } : { monster };
}

/**
 * The rest of the stat block: alignment, speed, ability scores, saves, skills, defences, senses,
 * languages, traits, reactions, legendary actions. Everything is optional — missing parts get
 * the defaults (all abilities 10, speed 30 ft.). Problems are written into fieldErrors.
 */
export function checkDetails(input, fieldErrors) {
  const d = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const text = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
  const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const details = structuredClone(EMPTY_DETAILS);

  details.alignment = text(d.alignment);
  if (details.alignment.length > 40) fieldErrors.alignment = 'Alignment: up to 40 characters.';
  details.armorType = text(d.armorType);
  if (details.armorType.length > 40) fieldErrors.armorType = 'Armor type: up to 40 characters, e.g. "natural armor".';
  details.hitDice = text(d.hitDice).replace(/\s/g, '').toLowerCase();
  if (details.hitDice && !HIT_DICE_RE.test(details.hitDice)) fieldErrors.hitDice = 'Write hit dice like 10d8+10.';

  const speed = d.speed && typeof d.speed === 'object' ? d.speed : {};
  for (const mode of SPEED_MODES) {
    const feet = speed[mode] === undefined || speed[mode] === '' ? EMPTY_DETAILS.speed[mode] : Number(speed[mode]);
    if (!whole(feet, 0, MAX_SPEED)) fieldErrors.speed = 'Speeds are whole numbers of feet (0 or more).';
    details.speed[mode] = feet;
  }
  details.speed.hover = speed.hover === true && details.speed.fly > 0;

  const abilities = d.abilities && typeof d.abilities === 'object' ? d.abilities : {};
  for (const key of STAT_KEYS) {
    const score = abilities[key] === undefined || abilities[key] === '' ? 10 : Number(abilities[key]);
    if (!whole(score, 1, 30)) fieldErrors[key] = 'Ability scores are whole numbers from 1 to 30.';
    details.abilities[key] = score;
  }

  const saves = Array.isArray(d.savingThrows) ? d.savingThrows : [];
  if (saves.some((key) => !STAT_KEYS.includes(key))) fieldErrors.savingThrows = 'Saving throws: choose abilities from the list.';
  details.savingThrows = STAT_KEYS.filter((key) => saves.includes(key));

  for (const key of TEXT_FIELDS) {
    details[key] = text(d[key]);
    if (details[key].length > 200) fieldErrors[key] = 'Up to 200 characters.';
  }

  for (const [key, title] of FEATURE_LISTS) {
    const list = d[key] === undefined || d[key] === null ? [] : d[key];
    if (!Array.isArray(list) || list.length > MAX_ENTRIES) { fieldErrors[key] = `${title}: up to ${MAX_ENTRIES}.`; continue; }
    details[key] = [];
    for (const [i, raw] of list.entries()) {
      const name = text(raw?.name);
      const description = String(raw?.description ?? '').trim();
      if (!name && !description) continue; // an empty row of the form
      if (name.length < 1 || name.length > 60) { fieldErrors[key] = `${title} ${i + 1}: the name must be 1–60 characters long.`; break; }
      if (description.length < 1 || description.length > 2000) { fieldErrors[key] = `${title} ${i + 1}: the description must be 1–2000 characters long.`; break; }
      details[key].push({ name, description });
    }
  }
  return details;
}

/* ---------- Characters ---------- */

// no game limit on speed (spells and magic items stack); 9999 only keeps out nonsense like 1e30
export const MAX_SPEED = 9999;
export const MAX_LONG_TEXT = 20000; // notes and backstory of a character

export const ABILITY_KEYS = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

/** → { character } or { fieldErrors } */
export function checkCharacter(input) {
  const text = (value, max) => String(value ?? '').trim().slice(0, max + 1);
  const character = {
    name: text(input.name, 60),
    race: text(input.race, 40),
    class_name: text(input.className ?? input.class_name, 40),
    level: Number(input.level),
    armor_class: Number(input.armorClass ?? input.armor_class),
    hit_points: Number(input.hitPoints ?? input.hit_points),
    speed: Number(input.speed),
    abilities: {},
    notes: String(input.notes ?? '').trim(),
    backstory: String(input.backstory ?? '').trim(),
  };
  const fieldErrors = {};
  const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (character.name.length < 1 || character.name.length > 60) fieldErrors.name = 'The name must be 1–60 characters long.';
  if (character.race.length < 1 || character.race.length > 40) fieldErrors.race = 'Race: 1–40 characters.';
  if (character.class_name.length < 1 || character.class_name.length > 40) fieldErrors.className = 'Class: 1–40 characters.';
  if (!whole(character.level, 1, 20)) fieldErrors.level = 'Level is a whole number from 1 to 20.';
  if (!whole(character.armor_class, 1, 30)) fieldErrors.armorClass = 'Armor Class is a whole number from 1 to 30.';
  if (!whole(character.hit_points, 1, MAX_HIT_POINTS)) fieldErrors.hitPoints = `Hit Points is a whole number from 1 to ${MAX_HIT_POINTS}.`;
  if (!whole(character.speed, 0, MAX_SPEED)) fieldErrors.speed = 'Speed is a whole number of feet (0 or more).';
  for (const key of ABILITY_KEYS) {
    const score = Number(input.abilities?.[key]);
    if (!whole(score, 1, 30)) fieldErrors[key] = 'Ability scores are whole numbers from 1 to 30.';
    character.abilities[key] = score;
  }
  if (character.notes.length > MAX_LONG_TEXT) fieldErrors.notes = `Notes: up to ${MAX_LONG_TEXT} characters.`;
  if (character.backstory.length > MAX_LONG_TEXT) fieldErrors.backstory = `Backstory: up to ${MAX_LONG_TEXT} characters.`;
  const checked = checkActions(input.actions);
  if (checked.error) fieldErrors.actions = checked.error;
  else character.actions = checked.actions;
  return Object.keys(fieldErrors).length ? { fieldErrors } : { character };
}

export { SESSION_COOKIE, tokenHash };
