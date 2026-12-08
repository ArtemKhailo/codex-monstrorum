// SQLite database through Node's built-in module node:sqlite (no extra packages).
// The whole database is one file: server/data/codex.db. It is created on the first start.

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security.js';

const SCHEMA = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    role          TEXT NOT NULL DEFAULT 'both',
    password_hash TEXT NOT NULL,              -- scrypt$salt$hash, never the password itself
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,              -- SHA-256 of the cookie value
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL               -- milliseconds since 1970
  );

  CREATE TABLE IF NOT EXISTS comments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    monster_index TEXT NOT NULL,              -- "adult-red-dragon"
    monster_name  TEXT NOT NULL,              -- "Adult Red Dragon" (to show without asking the API)
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body          TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS comments_by_monster ON comments (monster_index, created_at DESC);
`;

// Demo accounts from Lab 3 — now real rows with hashed passwords
const DEMO_USERS = [
  { username: 'artem', email: 'artem@example.com', role: 'both', password: 'dragon123' },
  { username: 'dm_olena', email: 'olena@example.com', role: 'dm', password: 'owlbear42' },
  { username: 'goblin42', email: 'goblin42@example.com', role: 'player', password: 'shinyrocks' },
];

const DEMO_COMMENTS = [
  ['adult-red-dragon', 'Adult Red Dragon', 'dm_olena', 5, '2026-11-02T18:10:00Z', 'Ran it as a level 12 boss fight. Fire Breath nearly wiped the party — keep Legendary Resistance in mind before planning crowd control.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'goblin42', 5, '2026-11-05T20:45:00Z', 'Wing Attack after a tail swipe is brutal: it knocks everyone prone and then the dragon simply flies away.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'artem', 4, '2026-11-08T16:00:00Z', 'Give it a lair with lava vents. Lair actions make the fight feel like a real volcano.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'dm_olena', 5, '2026-11-11T19:30:00Z', 'My players spent two sessions negotiating with it before the fight. Arrogance is its best roleplay hook.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'goblin42', 3, '2026-11-14T21:05:00Z', 'Too strong for a party of three at level 10, even with good tactics.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'artem', 5, '2026-11-17T17:40:00Z', 'Frightful Presence at the start of combat changes everything. Bring a paladin.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'dm_olena', 4, '2026-11-20T18:20:00Z', 'Fly-by tactics are great but keep it fair: let the ranger shine.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'goblin42', 5, '2026-11-23T20:00:00Z', 'Our fighter survived Fire Breath with 1 HP. Best session ever.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'artem', 5, '2026-11-26T19:15:00Z', 'The hoard description alone took my players twenty minutes.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'dm_olena', 4, '2026-11-29T18:50:00Z', 'Remember that it can climb: a dragon on the ceiling of a cave is terrifying.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'goblin42', 5, '2026-12-02T21:30:00Z', 'Fire immunity means our wizard had to rethink everything. Loved it.'],
  ['adult-red-dragon', 'Adult Red Dragon', 'artem', 5, '2026-12-05T17:00:00Z', 'Classic, iconic and still scary at level 15.'],
  ['owlbear', 'Owlbear', 'goblin42', 5, '2026-11-10T19:00:00Z', 'Perfect first "big monster" for a level 3 party.'],
  ['owlbear', 'Owlbear', 'dm_olena', 4, '2026-11-21T18:30:00Z', 'Hide a baby owlbear in the nest — your players will try to adopt it.'],
  ['owlbear', 'Owlbear', 'artem', 4, '2026-12-01T20:10:00Z', 'Two attacks per turn hit hard. Warn your low-level wizard.'],
  ['lich', 'Lich', 'dm_olena', 5, '2026-11-15T19:45:00Z', 'Find the phylactery first, or the fight means nothing.'],
  ['lich', 'Lich', 'artem', 5, '2026-11-28T18:00:00Z', 'Power Word Kill on round one taught my party humility.'],
  ['mimic', 'Mimic', 'goblin42', 4, '2026-11-12T20:20:00Z', 'Never trust a chest again.'],
  ['mimic', 'Mimic', 'artem', 3, '2026-11-25T17:30:00Z', 'Fun once. After that every player pokes every door with a stick.'],
];

export async function openDatabase(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);

  // First start: fill the empty database with demo data
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
    const addUser = db.prepare('INSERT INTO users (username, email, role, password_hash) VALUES (?, ?, ?, ?)');
    for (const user of DEMO_USERS) {
      addUser.run(user.username, user.email, user.role, await hashPassword(user.password));
    }
    const addComment = db.prepare(`
      INSERT INTO comments (monster_index, monster_name, user_id, rating, created_at, body)
      VALUES (?, ?, (SELECT id FROM users WHERE username = ?), ?, ?, ?)`);
    for (const row of DEMO_COMMENTS) addComment.run(...row);
  }

  return createQueries(db);
}

function createQueries(db) {
  const q = (sql) => db.prepare(sql);

  const statements = {
    userByName: q('SELECT id, username, email, role, password_hash FROM users WHERE username = ?'),
    userByEmail: q('SELECT id FROM users WHERE email = ?'),
    insertUser: q('INSERT INTO users (username, email, role, password_hash) VALUES (?, ?, ?, ?)'),

    insertSession: q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: q(`
      SELECT users.id, users.username, users.role FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?`),
    deleteSession: q('DELETE FROM sessions WHERE token_hash = ?'),
    deleteExpired: q('DELETE FROM sessions WHERE expires_at <= ?'),

    countComments: q('SELECT COUNT(*) AS n, ROUND(AVG(rating), 1) AS average FROM comments WHERE monster_index = ?'),
    pageOfComments: q(`
      SELECT comments.id, comments.rating, comments.body, comments.created_at, users.username
      FROM comments JOIN users ON users.id = comments.user_id
      WHERE comments.monster_index = ?
      ORDER BY comments.created_at DESC, comments.id DESC
      LIMIT ? OFFSET ?`),
    insertComment: q(`
      INSERT INTO comments (monster_index, monster_name, user_id, rating, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`),
    latestComments: q(`
      SELECT comments.id, comments.monster_index, comments.monster_name, comments.rating, comments.body,
             comments.created_at, users.username
      FROM comments JOIN users ON users.id = comments.user_id
      ORDER BY comments.created_at DESC, comments.id DESC
      LIMIT ?`),
    popular: q(`
      SELECT monster_index, monster_name, COUNT(*) AS votes, ROUND(AVG(rating), 1) AS average
      FROM comments GROUP BY monster_index
      ORDER BY votes DESC, average DESC
      LIMIT ?`),
  };

  return {
    findUser: (username) => statements.userByName.get(username),
    emailTaken: (email) => Boolean(statements.userByEmail.get(email)),
    createUser: ({ username, email, role, passwordHash }) =>
      Number(statements.insertUser.run(username, email, role, passwordHash).lastInsertRowid),

    createSession: (hash, userId, expiresAt) => statements.insertSession.run(hash, userId, expiresAt),
    sessionUser: (hash) => statements.sessionUser.get(hash, Date.now()) ?? null,
    deleteSession: (hash) => statements.deleteSession.run(hash),
    deleteExpiredSessions: () => statements.deleteExpired.run(Date.now()),

    commentSummary: (index) => statements.countComments.get(index),
    commentsPage: (index, limit, offset) => statements.pageOfComments.all(index, limit, offset),
    addComment: ({ monsterIndex, monsterName, userId, rating, body }) =>
      statements.insertComment.run(monsterIndex, monsterName, userId, rating, body, new Date().toISOString()),
    latestComments: (limit) => statements.latestComments.all(limit),
    popularMonsters: (limit) => statements.popular.all(limit),

    close: () => db.close(),
  };
}
