// REST API (Lab 6). Every endpoint answers with data, not with a whole page:
// JSON, a piece of HTML (comments.html) or a file to download (export).
// Resources are nouns in the address, the action is the HTTP method:
//   GET = read, POST = create, PATCH = change, DELETE = remove.
// Errors always look the same: { "error": { "code", "message", "fields"? } } with a fitting HTTP status.
// The full description for Swagger is in openapi.js → /api/docs.

import { readForm, sendJson } from './http.js';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  attemptLogin, register, startSession, endSession, checkComment, checkHomebrew, checkCharacter, publicUser,
  changeUsername, COMMENTS_PER_PAGE, INDEX_RE,
} from './accounts.js';
import { normalizeDetails, xpForCr, speedText, savingThrowsText, sensesText, proficiencyBonus, ABILITY_KEYS } from '../src/utils/statblock.js';
import { USERNAME_RE } from './security.js';
import { getMonster, getMonsterIndex } from './monsters.js';
import { readRaw, imageType, FILE_NAME_RE } from './uploads.js';
import { serveStatic } from './http.js';
import { toErrorPayload } from '../src/api/dndApi.js';
import { formatCr, formatArmorClass, formatSpeed, formatSenses, describeCreature, abilityModifier, signed, commentTargetHref } from '../src/utils/format.js';
import { openApiDocument, swaggerPage } from './openapi.js';

/* ---------- answer helpers ---------- */

const ok = (ctx, status, data) => sendJson(ctx.res, status, data, ctx.headers);

function fail(ctx, status, code, message, fields) {
  sendJson(ctx.res, status, { error: { code, message, ...(fields ? { fields } : {}) } }, ctx.headers);
}

function noContent(ctx) {
  ctx.res.writeHead(204, { 'Cache-Control': 'no-store', ...ctx.headers });
  ctx.res.end();
}

function sendFile(ctx, filename, type, body) {
  ctx.res.writeHead(200, {
    'Content-Type': `${type}; charset=utf-8`,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  ctx.res.end(body);
}

/** Stops the handler with 401 / 403 when the visitor may not do this. */
function needUser(ctx) {
  if (ctx.user) return true;
  fail(ctx, 401, 'unauthorized', 'Log in first.');
  return false;
}
function needAdmin(ctx) {
  if (!needUser(ctx)) return false;
  if (ctx.user.isAdmin) return true;
  fail(ctx, 403, 'forbidden', 'Only an administrator can do this.');
  return false;
}

function pageParams(url, defaultSize = COMMENTS_PER_PAGE) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const perPage = Math.min(20, Math.max(1, Number.parseInt(url.searchParams.get('perPage') ?? String(defaultSize), 10) || defaultSize));
  return { page, perPage, offset: (page - 1) * perPage };
}

const toId = (value) => (/^\d+$/.test(value) ? Number(value) : null);

/* ---------- what resources look like in JSON ---------- */

const commentJson = (row, viewer) => ({
  id: row.id,
  author: row.username,
  rating: row.rating,
  body: row.body,
  createdAt: row.created_at,
  ...(row.monster_index ? { monster: { index: row.monster_index, name: row.monster_name, href: commentTargetHref(row.monster_index) } } : {}),
  canDelete: Boolean(viewer && (viewer.isAdmin || viewer.username === row.username)),
});

const parseJson = (text, fallback) => { try { return JSON.parse(text); } catch { return fallback; } };

const homebrewJson = (row, viewer) => ({
  id: row.id,
  name: row.name,
  size: row.size,
  type: row.type,
  challengeRating: row.challenge_rating,
  armorClass: row.armor_class,
  hitPoints: row.hit_points,
  description: row.description,
  actions: parseJson(row.actions, []),
  details: normalizeDetails(parseJson(row.details, {})),
  image: row.image ? `/uploads/${row.image}` : null,
  author: row.author,
  status: row.status,
  reviewNote: row.review_note ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at ?? null,
  canEdit: Boolean(viewer && viewer.id === row.user_id),
  canDelete: Boolean(viewer && (viewer.isAdmin || viewer.id === row.user_id)),
});

const characterJson = (row, viewer) => {
  const owner = Boolean(viewer && viewer.id === row.user_id);
  return {
    id: row.id,
    name: row.name,
    race: row.race,
    className: row.class_name,
    level: row.level,
    armorClass: row.armor_class,
    hitPoints: row.hit_points,
    speed: row.speed,
    abilities: parseJson(row.abilities, {}),
    actions: parseJson(row.actions, []),
    notes: row.notes,
    backstory: row.backstory ?? '',
    image: row.image ? `/uploads/${row.image}` : null,
    owner: row.owner,
    shareUrl: owner && row.share_token ? `/characters/shared/${row.share_token}` : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    canEdit: owner,
  };
};

const summaryJson = (summary) => ({ total: summary.n, average: summary.average });

/* ---------- Markdown export of a stat block (plain text data) ---------- */

function statblockMarkdown(m) {
  const lines = [
    `# ${m.name}`, '', `*${describeCreature(m)}*`, '',
    `- **Armor Class** ${formatArmorClass(m.armor_class)}`,
    `- **Hit Points** ${m.hit_points} (${m.hit_points_roll ?? m.hit_dice})`,
    `- **Speed** ${formatSpeed(m.speed)}`, '',
    '| STR | DEX | CON | INT | WIS | CHA |', '|---|---|---|---|---|---|',
    `| ${['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((k) => `${m[k]} (${signed(abilityModifier(m[k]))})`).join(' | ')} |`, '',
    `- **Senses** ${formatSenses(m.senses)}`,
    `- **Languages** ${m.languages || '—'}`,
    `- **Challenge** ${formatCr(m.challenge_rating)} (${m.xp} XP)`,
  ];
  for (const [title, list] of [['Traits', m.special_abilities], ['Actions', m.actions], ['Legendary Actions', m.legendary_actions], ['Reactions', m.reactions]]) {
    if (list?.length) lines.push('', `## ${title}`, '', ...list.map((item) => `***${item.name}.*** ${item.desc}\n`));
  }
  lines.push('', '---', 'Exported from Codex Monstrorum · SRD 5.1, CC BY 4.0');
  return lines.join('\n');
}

const filename = (row, ext) => `${row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'monster'}.${ext}`;

/** A Workshop monster in the same Markdown layout as the SRD export */
function homebrewMarkdown(row, d) {
  const optional = [
    ['Saving Throws', savingThrowsText(d, row.challenge_rating)], ['Skills', d.skills],
    ['Damage Vulnerabilities', d.damageVulnerabilities], ['Damage Resistances', d.damageResistances],
    ['Damage Immunities', d.damageImmunities], ['Condition Immunities', d.conditionImmunities],
  ].filter(([, value]) => value).map(([label, value]) => `- **${label}** ${value}`);
  const lines = [
    `# ${row.name}`, '', `*${describeCreature({ size: row.size, type: row.type, alignment: d.alignment })}*`, '',
    `- **Armor Class** ${row.armor_class}${d.armorType ? ` (${d.armorType})` : ''}`,
    `- **Hit Points** ${row.hit_points}${d.hitDice ? ` (${d.hitDice})` : ''}`,
    `- **Speed** ${speedText(d.speed)}`, '',
    '| STR | DEX | CON | INT | WIS | CHA |', '|---|---|---|---|---|---|',
    `| ${ABILITY_KEYS.map((k) => `${d.abilities[k]} (${signed(abilityModifier(d.abilities[k]))})`).join(' | ')} |`, '',
    ...optional,
    `- **Senses** ${sensesText(d)}`,
    `- **Languages** ${d.languages || '—'}`,
    `- **Challenge** ${formatCr(row.challenge_rating)} (${xpForCr(row.challenge_rating).toLocaleString('en-US')} XP)`,
    `- **Proficiency Bonus** ${signed(proficiencyBonus(row.challenge_rating))}`,
    '', row.description,
  ];
  const actions = parseJson(row.actions, []).map((a) => ({
    name: a.name,
    description: [a.attackBonus !== null && a.attackBonus !== undefined ? `${signed(a.attackBonus)} to hit.` : '', a.damage ? `Damage: ${a.damage}.` : '', a.description].filter(Boolean).join(' '),
  }));
  for (const [title, list] of [['Traits', d.traits], ['Actions', actions], ['Reactions', d.reactions], ['Legendary Actions', d.legendaryActions]]) {
    if (list.length) lines.push('', `## ${title}`, '', ...list.map((item) => `***${item.name}.*** ${item.description}\n`));
  }
  lines.push('', '---', `Forged by ${row.author} in the Codex Monstrorum Workshop`);
  return lines.join('\n');
}

/* ---------- endpoints ---------- */

export function createApiRoutes({ db, renderer, uploads, dataDir }) {
  async function loadMonster(ctx) {
    const { index } = ctx.params;
    if (!INDEX_RE.test(index)) { fail(ctx, 400, 'bad-request', 'A monster index may contain only lowercase letters, digits and hyphens.'); return null; }
    try {
      return await getMonster(index);
    } catch (error) {
      const payload = toErrorPayload(error);
      if (payload.kind === 'not-found') fail(ctx, 404, 'not-found', `No monster called “${index}”.`);
      else fail(ctx, 502, 'upstream', `The D&D 5e API did not answer: ${payload.message}`);
      return null;
    }
  }

  // --- session & users ---

  const getSession = (ctx) => ok(ctx, 200, { user: ctx.user });

  async function createSession(ctx) {
    const result = await attemptLogin(db, ctx.req, await readForm(ctx.req));
    if (!result.user) {
      const code = { 401: 'wrong-credentials', 403: 'blocked', 422: 'validation', 429: 'too-many-attempts' }[result.status];
      return fail(ctx, result.status, code, result.error, result.fieldErrors);
    }
    startSession(db, ctx, result.user.id);
    return ok(ctx, 200, { user: result.user });
  }

  function deleteSession(ctx) {
    endSession(db, ctx);
    noContent(ctx);
  }

  async function createUser(ctx) {
    const result = await register(db, await readForm(ctx.req));
    if (!result.user) return fail(ctx, 422, 'validation', result.error, result.fieldErrors);
    startSession(db, ctx, result.user.id);
    ctx.headers.Location = '/api/session';
    return ok(ctx, 201, { user: result.user });
  }

  function usernameAvailable(ctx) {
    const username = String(ctx.url.searchParams.get('username') ?? '').trim();
    const valid = USERNAME_RE.test(username);
    ok(ctx, 200, { username, valid, available: valid && !db.findUser(username) });
  }

  function listUsers(ctx) {
    if (!needAdmin(ctx)) return;
    ok(ctx, 200, {
      items: db.listUsers().map((u) => ({
        id: u.id, username: u.username, email: u.email, role: u.role, isAdmin: Boolean(u.is_admin),
        isBlocked: Boolean(u.is_blocked), avatar: u.avatar ? `/uploads/${u.avatar}` : null,
        createdAt: u.created_at, comments: u.comments, homebrew: u.homebrew,
      })),
    });
  }

  function deleteUser(ctx) {
    if (!needAdmin(ctx)) return;
    const id = toId(ctx.params.id);
    if (id === ctx.user.id) return fail(ctx, 409, 'conflict', 'You cannot delete your own account here.');
    const files = id === null ? [] : db.filesOfUser(id); // read before the rows disappear (ON DELETE CASCADE)
    if (id === null || !db.deleteUser(id)) return fail(ctx, 404, 'not-found', 'No such user.');
    for (const file of files) uploads.remove(file);
    noContent(ctx);
  }

  // --- comments of a monster ---

  function listMonsterComments(ctx) {
    const { index } = ctx.params;
    if (!INDEX_RE.test(index)) return fail(ctx, 400, 'bad-request', 'Bad monster index.');
    const { page, perPage, offset } = pageParams(ctx.url);
    const summary = db.commentSummary(index);
    ok(ctx, 200, {
      monster: index,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil(summary.n / perPage)),
      ...summaryJson(summary),
      items: db.commentsPage(index, perPage, offset).map((row) => commentJson(row, ctx.user)),
    });
  }

  /** The same comments as a ready piece of HTML (<li> items), rendered by React on the server. */
  async function monsterCommentsHtml(ctx) {
    const { index } = ctx.params;
    if (!INDEX_RE.test(index)) return fail(ctx, 400, 'bad-request', 'Bad monster index.');
    const { page, perPage, offset } = pageParams(ctx.url);
    const summary = db.commentSummary(index);
    const { renderCommentItems } = await renderer();
    ctx.res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Page': String(page),
      'X-Total-Pages': String(Math.max(1, Math.ceil(summary.n / perPage))),
      'X-Total-Count': String(summary.n),
    });
    ctx.res.end(renderCommentItems(db.commentsPage(index, perPage, offset), ctx.user));
  }

  async function addMonsterComment(ctx) {
    if (!needUser(ctx)) return;
    const form = await readForm(ctx.req);
    const checked = checkComment(form);
    if (checked.error) return fail(ctx, 422, 'validation', checked.error, { [checked.field]: checked.error });
    const monster = await loadMonster(ctx);
    if (!monster) return;

    const { lastInsertRowid } = db.addComment({ monsterIndex: monster.index, monsterName: monster.name, userId: ctx.user.id, ...checked });
    const row = { id: Number(lastInsertRowid), username: ctx.user.username, rating: checked.rating, body: checked.body, created_at: new Date().toISOString() };
    const { renderCommentItems } = await renderer();
    ctx.headers.Location = `/api/monsters/${monster.index}/comments`;
    ok(ctx, 201, {
      comment: commentJson(row, ctx.user),
      html: renderCommentItems([row], ctx.user),
      ...summaryJson(db.commentSummary(monster.index)),
    });
  }

  // --- all comments: mine (profile) or everybody's (admin) ---

  function listComments(ctx) {
    if (!needUser(ctx)) return;
    const mine = ctx.url.searchParams.get('author') === 'me';
    if (!mine && !ctx.user.isAdmin) return fail(ctx, 403, 'forbidden', 'Only an administrator can see all comments. Use ?author=me.');
    const { page, perPage, offset } = pageParams(ctx.url, 10);
    const total = mine ? db.countCommentsByUser(ctx.user.id) : db.countAllComments();
    const rows = mine ? db.commentsByUser(ctx.user.id, perPage, offset) : db.allComments(perPage, offset);
    ok(ctx, 200, {
      page, perPage, total, totalPages: Math.max(1, Math.ceil(total / perPage)),
      items: rows.map((row) => commentJson(row, ctx.user)),
    });
  }

  function deleteComment(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const comment = id === null ? null : db.commentById(id);
    if (!comment) return fail(ctx, 404, 'not-found', 'No such comment.');
    if (!ctx.user.isAdmin && comment.user_id !== ctx.user.id) return fail(ctx, 403, 'forbidden', 'You can delete only your own comments.');
    db.deleteComment(id);
    ok(ctx, 200, { deleted: id, ...summaryJson(db.commentSummary(comment.monster_index)) });
  }

  // --- file downloads ---

  async function exportMonster(ctx) {
    const monster = await loadMonster(ctx);
    if (!monster) return;
    const summary = db.commentSummary(monster.index);
    if (ctx.url.searchParams.get('format') === 'md') {
      return sendFile(ctx, `${monster.index}.md`, 'text/markdown', statblockMarkdown(monster));
    }
    const data = { ...monster, codex: { ...summaryJson(summary), exportedAt: new Date().toISOString(), source: 'Codex Monstrorum · SRD 5.1, CC BY 4.0' } };
    sendFile(ctx, `${monster.index}.json`, 'application/json', JSON.stringify(data, null, 2));
  }

  // --- Workshop (homebrew monsters) ---

  const canSee = (row, viewer) => row && (row.status === 'approved' || viewer?.isAdmin || viewer?.id === row.user_id);

  function listHomebrew(ctx) {
    const mine = ctx.url.searchParams.get('mine') === '1';
    const status = ctx.url.searchParams.get('status') ?? (mine ? null : 'approved');
    if (status !== null && !['approved', 'pending', 'rejected'].includes(status)) return fail(ctx, 400, 'bad-request', 'status must be approved, pending or rejected.');
    if (mine && !needUser(ctx)) return;
    if (!mine && status !== 'approved' && !needAdmin(ctx)) return;
    const rows = db.listHomebrew({ status, userId: mine ? ctx.user.id : null });
    ok(ctx, 200, { items: rows.map((row) => homebrewJson(row, ctx.user)) });
  }

  async function createHomebrew(ctx) {
    if (!needUser(ctx)) return;
    const checked = checkHomebrew(await readForm(ctx.req));
    if (checked.fieldErrors) return fail(ctx, 422, 'validation', 'Please fix the highlighted fields.', checked.fieldErrors);
    const id = db.createHomebrew(ctx.user.id, checked.monster);
    ctx.headers.Location = `/api/homebrew/${id}`;
    ok(ctx, 201, { item: homebrewJson(db.homebrewById(id), ctx.user) });
  }

  function getHomebrew(ctx) {
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!canSee(row, ctx.user)) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    ok(ctx, 200, { item: homebrewJson(row, ctx.user) });
  }

  function exportHomebrew(ctx) {
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!canSee(row, ctx.user)) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    const format = ctx.url.searchParams.get('format') ?? 'json';
    if (!['json', 'md'].includes(format)) return fail(ctx, 400, 'bad-request', 'format must be "json" or "md".');
    // field names like in the D&D 5e API, so the file can be imported back (or into other tools)
    const d = normalizeDetails(parseJson(row.details, {}));
    const list = (text) => text.split(',').map((part) => part.trim()).filter((part) => part && part !== '—');
    const features = (items) => items.map((f) => ({ name: f.name, desc: f.description }));
    const data = {
      name: row.name, size: row.size, type: row.type, alignment: d.alignment,
      armor_class: row.armor_class, armor_type: d.armorType, hit_points: row.hit_points, hit_dice: d.hitDice,
      speed: Object.fromEntries(Object.entries(d.speed).filter(([mode, v]) => (mode === 'hover' ? v : mode === 'walk' || v > 0)).map(([mode, v]) => [mode, mode === 'hover' ? true : `${v} ft.`])),
      ...d.abilities,
      saving_throws: d.savingThrows, skills: d.skills,
      damage_vulnerabilities: list(d.damageVulnerabilities), damage_resistances: list(d.damageResistances),
      damage_immunities: list(d.damageImmunities), condition_immunities: list(d.conditionImmunities),
      senses: sensesText(d), languages: d.languages,
      challenge_rating: row.challenge_rating, xp: xpForCr(row.challenge_rating), desc: row.description,
      special_abilities: features(d.traits), actions: parseJson(row.actions, []),
      reactions: features(d.reactions), legendary_actions: features(d.legendaryActions),
      author: row.author, source: 'Codex Monstrorum Workshop',
    };
    if (format === 'md') {
      return sendFile(ctx, filename(row, 'md'), 'text/markdown', homebrewMarkdown(row, d));
    }
    sendFile(ctx, filename(row, 'json'), 'application/json', JSON.stringify(data, null, 2));
  }

  async function reviewHomebrew(ctx) {
    if (!needAdmin(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    const { status, note } = await readForm(ctx.req);
    if (!['approved', 'rejected', 'pending'].includes(status)) return fail(ctx, 422, 'validation', 'status must be approved, rejected or pending.', { status: 'Unknown status.' });
    const reason = String(note ?? '').trim().slice(0, 300) || null;
    if (status === 'rejected' && !reason) return fail(ctx, 422, 'validation', 'Say why the monster is rejected.', { note: 'A reason is required.' });
    db.reviewHomebrew(id, status, status === 'rejected' ? reason : null);
    ok(ctx, 200, { item: homebrewJson(db.homebrewById(id), ctx.user) });
  }

  function deleteHomebrew(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    if (!ctx.user.isAdmin && row.user_id !== ctx.user.id) return fail(ctx, 403, 'forbidden', 'You can delete only your own monsters.');
    db.deleteHomebrew(id);
    uploads.remove(row.image); // the picture file goes too
    noContent(ctx);
  }

  // --- Workshop: edit, picture, comments ---

  /** PUT = replace the monster with the new version; it goes back to moderation */
  async function updateHomebrew(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    if (row.user_id !== ctx.user.id) return fail(ctx, 403, 'forbidden', 'Only the author can edit this monster.');
    const checked = checkHomebrew(await readForm(ctx.req));
    if (checked.fieldErrors) return fail(ctx, 422, 'validation', 'Please fix the highlighted fields.', checked.fieldErrors);
    db.updateHomebrew(id, checked.monster);
    ok(ctx, 200, { item: homebrewJson(db.homebrewById(id), ctx.user) });
  }

  async function putHomebrewImage(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    if (row.user_id !== ctx.user.id && !ctx.user.isAdmin) return fail(ctx, 403, 'forbidden', 'Only the author can change the picture.');
    const bytes = await readRaw(ctx.req);
    const ext = imageType(bytes);
    if (!ext) return fail(ctx, 415, 'unsupported-media-type', 'Upload a PNG, JPEG or WebP picture (up to 1 MB).');
    const name = uploads.save(`homebrew-${id}`, bytes, ext);
    uploads.remove(row.image);
    db.setHomebrewImage(id, name);
    ok(ctx, 200, { item: homebrewJson(db.homebrewById(id), ctx.user) });
  }

  function deleteHomebrewImage(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    if (row.user_id !== ctx.user.id && !ctx.user.isAdmin) return fail(ctx, 403, 'forbidden', 'Only the author can change the picture.');
    uploads.remove(row.image);
    db.setHomebrewImage(id, null);
    noContent(ctx);
  }

  function listHomebrewComments(ctx) {
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!canSee(row, ctx.user)) return fail(ctx, 404, 'not-found', 'No such monster in the Workshop.');
    const key = `hb:${id}`;
    const { page, perPage, offset } = pageParams(ctx.url);
    const summary = db.commentSummary(key);
    ok(ctx, 200, {
      page, perPage, totalPages: Math.max(1, Math.ceil(summary.n / perPage)), ...summaryJson(summary),
      items: db.commentsPage(key, perPage, offset).map((r) => commentJson(r, ctx.user)),
    });
  }

  async function addHomebrewComment(ctx) {
    if (!needUser(ctx)) return;
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.homebrewById(id);
    if (!row || row.status !== 'approved') return fail(ctx, 404, 'not-found', 'Only published Workshop monsters can be commented.');
    const checked = checkComment(await readForm(ctx.req));
    if (checked.error) return fail(ctx, 422, 'validation', checked.error, { [checked.field]: checked.error });
    const key = `hb:${id}`;
    const { lastInsertRowid } = db.addComment({ monsterIndex: key, monsterName: row.name, userId: ctx.user.id, ...checked });
    const comment = { id: Number(lastInsertRowid), username: ctx.user.username, rating: checked.rating, body: checked.body, created_at: new Date().toISOString() };
    ok(ctx, 201, { comment: commentJson(comment, ctx.user), ...summaryJson(db.commentSummary(key)) });
  }

  // --- Characters (only the owner sees and edits them; a share link gives read-only access) ---

  const ownCharacter = (ctx) => {
    const id = toId(ctx.params.id);
    const row = id === null ? null : db.characterById(id);
    if (!row || row.user_id !== ctx.user.id) { fail(ctx, 404, 'not-found', 'No such character among yours.'); return null; }
    return row;
  };

  function listCharacters(ctx) {
    if (!needUser(ctx)) return;
    ok(ctx, 200, { items: db.charactersOf(ctx.user.id).map((row) => characterJson({ ...row, owner: ctx.user.username }, ctx.user)) });
  }

  async function createCharacter(ctx) {
    if (!needUser(ctx)) return;
    const checked = checkCharacter(await readForm(ctx.req));
    if (checked.fieldErrors) return fail(ctx, 422, 'validation', 'Please fix the highlighted fields.', checked.fieldErrors);
    const id = db.createCharacter(ctx.user.id, checked.character);
    ctx.headers.Location = `/api/characters/${id}`;
    ok(ctx, 201, { item: characterJson(db.characterById(id), ctx.user) });
  }

  function getCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (row) ok(ctx, 200, { item: characterJson(row, ctx.user) });
  }

  async function updateCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    const checked = checkCharacter(await readForm(ctx.req));
    if (checked.fieldErrors) return fail(ctx, 422, 'validation', 'Please fix the highlighted fields.', checked.fieldErrors);
    db.updateCharacter(row.id, checked.character);
    ok(ctx, 200, { item: characterJson(db.characterById(row.id), ctx.user) });
  }

  function deleteCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    db.deleteCharacter(row.id);
    uploads.remove(row.image);
    noContent(ctx);
  }

  /** The portrait: the picture file itself is the request body (like the avatar) */
  async function putCharacterImage(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    const bytes = await readRaw(ctx.req);
    const ext = imageType(bytes);
    if (!ext) return fail(ctx, 415, 'unsupported-media-type', 'Upload a PNG, JPEG or WebP picture (up to 1 MB).');
    db.setCharacterImage(row.id, uploads.save(`character-${row.id}`, bytes, ext));
    uploads.remove(row.image);
    ok(ctx, 200, { item: characterJson(db.characterById(row.id), ctx.user) });
  }

  function deleteCharacterImage(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    uploads.remove(row.image);
    db.setCharacterImage(row.id, null);
    ok(ctx, 200, { item: characterJson(db.characterById(row.id), ctx.user) });
  }

  function shareCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    if (!row.share_token) db.setShareToken(row.id, randomBytes(12).toString('base64url'));
    ok(ctx, 200, { item: characterJson(db.characterById(row.id), ctx.user) });
  }

  function unshareCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    db.setShareToken(row.id, null);
    ok(ctx, 200, { item: characterJson(db.characterById(row.id), ctx.user) });
  }

  function sharedCharacter(ctx) {
    const token = ctx.params.token;
    const row = /^[A-Za-z0-9_-]{8,64}$/.test(token) ? db.characterByToken(token) : null;
    if (!row) return fail(ctx, 404, 'not-found', 'This link does not work any more: the owner stopped sharing the character.');
    ok(ctx, 200, { item: characterJson(row, null) });
  }

  function exportCharacter(ctx) {
    if (!needUser(ctx)) return;
    const row = ownCharacter(ctx);
    if (!row) return;
    const { id, canEdit, shareUrl, owner, ...data } = characterJson(row, ctx.user);
    const filename = `${row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'character'}.json`;
    sendFile(ctx, filename, 'application/json', JSON.stringify({ ...data, source: 'Codex Monstrorum character sheet' }, null, 2));
  }

  // --- Users: roles, blocking, avatars ---

  async function updateUser(ctx) {
    if (!needAdmin(ctx)) return;
    const id = toId(ctx.params.id);
    const target = id === null ? null : db.findUserById(id);
    if (!target) return fail(ctx, 404, 'not-found', 'No such user.');
    if (target.id === ctx.user.id) return fail(ctx, 409, 'conflict', 'You cannot change your own role or block yourself.');
    const body = await readForm(ctx.req);
    const isAdmin = typeof body.isAdmin === 'boolean' ? body.isAdmin : Boolean(target.is_admin);
    const isBlocked = typeof body.isBlocked === 'boolean' ? body.isBlocked : Boolean(target.is_blocked);
    db.setUserFlags(id, { isAdmin, isBlocked });
    if (isBlocked) db.deleteSessionsOf(id); // a blocked user is logged out everywhere at once
    const u = db.findUserById(id);
    ok(ctx, 200, { item: { id: u.id, username: u.username, isAdmin: Boolean(u.is_admin), isBlocked: Boolean(u.is_blocked) } });
  }

  // Profile: change your own username (the current password is required)
  async function updateMe(ctx) {
    if (!needUser(ctx)) return;
    const result = await changeUsername(db, ctx.req, ctx.user.id, await readForm(ctx.req));
    if (!result.user) {
      return fail(ctx, result.status, result.status === 429 ? 'too-many-attempts' : 'validation', result.error, result.fieldErrors);
    }
    ok(ctx, 200, { user: result.user });
  }

  async function putAvatar(ctx) {
    if (!needUser(ctx)) return;
    const bytes = await readRaw(ctx.req);
    const ext = imageType(bytes);
    if (!ext) return fail(ctx, 415, 'unsupported-media-type', 'Upload a PNG, JPEG or WebP picture (up to 1 MB).');
    const previous = db.findUserById(ctx.user.id).avatar;
    db.setAvatar(ctx.user.id, uploads.save(`avatar-${ctx.user.id}`, bytes, ext));
    uploads.remove(previous);
    ok(ctx, 200, { user: publicUser(db.findUserById(ctx.user.id)) });
  }

  function deleteAvatar(ctx) {
    if (!needUser(ctx)) return;
    uploads.remove(db.findUserById(ctx.user.id).avatar);
    db.setAvatar(ctx.user.id, null);
    ok(ctx, 200, { user: publicUser(db.findUserById(ctx.user.id)) });
  }

  function adminStats(ctx) {
    if (!needAdmin(ctx)) return;
    ok(ctx, 200, db.stats());
  }

  // --- type & size of every SRD monster (for the bestiary filters) ---

  async function monsterIndex(ctx) {
    try {
      ok(ctx, 200, await getMonsterIndex(path.join(dataDir, 'monster-index.json')));
    } catch (error) {
      fail(ctx, 502, 'upstream', `The D&D 5e API did not answer: ${toErrorPayload(error).message}`);
    }
  }

  // --- uploaded pictures ---

  function uploadedFile(ctx) {
    const { file } = ctx.params;
    if (!FILE_NAME_RE.test(file) || !serveStatic(uploads.dir, `/${file}`, ctx.res)) fail(ctx, 404, 'not-found', 'No such file.');
  }

  // --- documentation ---

  const openapi = (ctx) => ok(ctx, 200, openApiDocument);
  function docs(ctx) {
    ctx.res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    ctx.res.end(swaggerPage);
  }

  return [
    ['GET', '/api/session', getSession],
    ['POST', '/api/session', createSession],
    ['DELETE', '/api/session', deleteSession],
    ['POST', '/api/users', createUser],
    ['GET', '/api/users', listUsers],
    ['DELETE', '/api/users/:id', deleteUser],
    ['GET', '/api/username-available', usernameAvailable],
    ['GET', '/api/monsters/:index/comments', listMonsterComments],
    ['GET', '/api/monsters/:index/comments.html', monsterCommentsHtml],
    ['POST', '/api/monsters/:index/comments', addMonsterComment],
    ['GET', '/api/monsters/:index/export', exportMonster],
    ['GET', '/api/comments', listComments],
    ['DELETE', '/api/comments/:id', deleteComment],
    ['GET', '/api/homebrew', listHomebrew],
    ['POST', '/api/homebrew', createHomebrew],
    ['GET', '/api/homebrew/:id', getHomebrew],
    ['GET', '/api/homebrew/:id/export', exportHomebrew],
    ['PATCH', '/api/homebrew/:id', reviewHomebrew],
    ['DELETE', '/api/homebrew/:id', deleteHomebrew],
    ['PUT', '/api/homebrew/:id', updateHomebrew],
    ['PUT', '/api/homebrew/:id/image', putHomebrewImage],
    ['DELETE', '/api/homebrew/:id/image', deleteHomebrewImage],
    ['GET', '/api/homebrew/:id/comments', listHomebrewComments],
    ['POST', '/api/homebrew/:id/comments', addHomebrewComment],
    ['GET', '/api/characters', listCharacters],
    ['POST', '/api/characters', createCharacter],
    ['GET', '/api/characters/:id', getCharacter],
    ['PUT', '/api/characters/:id', updateCharacter],
    ['DELETE', '/api/characters/:id', deleteCharacter],
    ['PUT', '/api/characters/:id/image', putCharacterImage],
    ['DELETE', '/api/characters/:id/image', deleteCharacterImage],
    ['POST', '/api/characters/:id/share', shareCharacter],
    ['DELETE', '/api/characters/:id/share', unshareCharacter],
    ['GET', '/api/characters/:id/export', exportCharacter],
    ['GET', '/api/shared/characters/:token', sharedCharacter],
    ['PATCH', '/api/users/me', updateMe], // before /api/users/:id, otherwise "me" would be taken for an id
    ['PATCH', '/api/users/:id', updateUser],
    ['PUT', '/api/users/me/avatar', putAvatar],
    ['DELETE', '/api/users/me/avatar', deleteAvatar],
    ['GET', '/api/admin/stats', adminStats],
    ['GET', '/api/monster-index', monsterIndex],
    ['GET', '/uploads/:file', uploadedFile],
    ['GET', '/api/openapi.json', openapi],
    ['GET', '/api/docs', docs],
  ];
}
