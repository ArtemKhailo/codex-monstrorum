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

  -- Lab 6: monsters made by users in the Workshop; an admin approves them before they are public
  CREATE TABLE IF NOT EXISTS homebrew (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    size             TEXT NOT NULL,
    type             TEXT NOT NULL,
    challenge_rating REAL NOT NULL,
    armor_class      INTEGER NOT NULL,
    hit_points       INTEGER NOT NULL,
    description      TEXT NOT NULL,
    status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    review_note      TEXT,
    created_at       TEXT NOT NULL,
    reviewed_at      TEXT
  );
  CREATE INDEX IF NOT EXISTS homebrew_by_status ON homebrew (status, created_at DESC);

  -- Character sheets (course project). share_token: a random key for a read-only link
  CREATE TABLE IF NOT EXISTS characters (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    race          TEXT NOT NULL,
    class_name    TEXT NOT NULL,
    level         INTEGER NOT NULL,
    armor_class   INTEGER NOT NULL,
    hit_points    INTEGER NOT NULL,
    speed         INTEGER NOT NULL,
    abilities     TEXT NOT NULL,              -- JSON: { "strength": 16, ... }
    actions       TEXT NOT NULL DEFAULT '[]', -- JSON: [{ "name", "attackBonus", "damage", "description" }]
    notes         TEXT NOT NULL DEFAULT '',
    share_token   TEXT UNIQUE,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  );
`;

// Demo actions (Workshop monsters and the demo character)
const DEMO_ACTIONS = {
  'Bog Witch': [
    { name: 'Claws', attackBonus: 5, damage: '2d6+3 slashing', description: 'Melee, reach 5 ft.' },
    { name: 'Marsh Curse', attackBonus: null, damage: '3d8 necrotic', description: 'DC 13 Wisdom save, half on success.' },
  ],
  'Bone Warden': [
    { name: 'Bone Glaive', attackBonus: 7, damage: '2d10+4 slashing', description: 'Melee, reach 10 ft.' },
    { name: 'Rattle of the Fallen', attackBonus: null, damage: '4d6 psychic', description: 'Every creature within 15 ft., DC 14 Wisdom save.' },
  ],
  'Shadow Cat': [{ name: 'Bite', attackBonus: 4, damage: '1d6+2 piercing', description: 'Melee; the cat then vanishes into the nearest shadow.' }],
  'Rust Gremlin': [{ name: 'Corroding Touch', attackBonus: 3, damage: '1d4+1 acid', description: 'Non-magical metal armour hit by it loses 1 AC.' }],
};

// Full stat blocks of the demo Workshop monsters (course project)
const DEMO_DETAILS = {
  'Bog Witch': {
    alignment: 'neutral evil', armorType: 'natural armor', hitDice: '10d8+10',
    speed: { walk: 30, swim: 30 },
    abilities: { strength: 16, dexterity: 12, constitution: 13, intelligence: 14, wisdom: 15, charisma: 16 },
    savingThrows: ['wisdom', 'charisma'],
    skills: 'Deception +5, Insight +4, Stealth +3',
    damageResistances: 'cold, poison', conditionImmunities: 'charmed',
    senses: 'darkvision 60 ft.', languages: 'Common, Sylvan, Aquan',
    traits: [
      { name: 'Amphibious', description: 'The witch can breathe air and water.' },
      { name: 'Heron Shape', description: 'As an action, the witch turns into a grey heron or back. Her statistics stay the same, except that as a heron she has a flying speed of 60 ft. and cannot speak.' },
      { name: 'Price of a Memory', description: 'A creature that accepts a bargain with the witch forgets one memory of her choice until the curse is lifted.' },
    ],
    reactions: [{ name: 'Muddy Veil', description: 'When a creature the witch can see hits her, she sinks into the mire: the attacker has disadvantage on attack rolls against her until the start of her next turn.' }],
  },
  'Bone Warden': {
    alignment: 'lawful neutral', armorType: 'bone plate', hitDice: '10d10+40',
    speed: { walk: 30 },
    abilities: { strength: 20, dexterity: 10, constitution: 18, intelligence: 8, wisdom: 12, charisma: 6 },
    savingThrows: ['strength', 'constitution'],
    skills: 'Athletics +8, Perception +4',
    damageVulnerabilities: 'bludgeoning', damageImmunities: 'poison', conditionImmunities: 'exhaustion, frightened, poisoned',
    senses: 'darkvision 60 ft.', languages: "understands Common but can't speak",
    traits: [
      { name: 'Ossuary Memory', description: 'The warden knows the names and deeds of every knight whose bones it is made of, and can answer one question about them each day.' },
      { name: 'Turn Resistance', description: 'The warden has advantage on saving throws against any effect that turns undead.' },
    ],
    reactions: [{ name: 'Shield of Bones', description: 'When a creature within 5 ft. of the warden is hit by an attack, the warden adds 3 to that creature\'s AC against the attack, possibly causing a miss.' }],
    legendaryActions: [
      { name: 'Step', description: 'The warden moves up to half its speed without provoking opportunity attacks.' },
      { name: 'Glaive Sweep (Costs 2 Actions)', description: 'The warden makes one Bone Glaive attack against every creature within 10 ft. of it.' },
    ],
  },
  'Shadow Cat': {
    alignment: 'chaotic neutral', hitDice: '4d6+4',
    speed: { walk: 40, climb: 30 },
    abilities: { strength: 8, dexterity: 18, constitution: 12, intelligence: 6, wisdom: 14, charisma: 10 },
    skills: 'Perception +4, Sleight of Hand +6, Stealth +8',
    damageResistances: 'necrotic', senses: 'darkvision 120 ft.', languages: '—',
    traits: [
      { name: 'Shadow Step', description: 'As a bonus action, the cat teleports up to 30 ft. from one area of dim light or darkness to another that it can see.' },
      { name: 'Sunlight Sensitivity', description: 'In sunlight the cat has disadvantage on attack rolls and on Wisdom (Perception) checks that rely on sight.' },
    ],
  },
  'Rust Gremlin': {
    alignment: 'chaotic neutral', hitDice: '2d4+4',
    speed: { walk: 20, climb: 20 },
    abilities: { strength: 4, dexterity: 15, constitution: 14, intelligence: 10, wisdom: 10, charisma: 7 },
    skills: 'Stealth +4', damageImmunities: 'acid', senses: 'darkvision 60 ft.', languages: 'Sylvan',
    traits: [
      { name: 'Rust Metabolism', description: 'When the gremlin eats a pound of iron or steel (an action), it regains 1d4 hit points.' },
      { name: 'Hide in Armour', description: 'The gremlin can hide inside a suit of armour worn by a Medium or larger creature.' },
    ],
  },
};

const DEMO_HOMEBREW = [
  ['dm_olena', 'Bog Witch', 'Medium', 'fey', 3, 13, 55, 'A hag of the drowned marshes who trades curses for memories. She speaks only in riddles and can turn into a heron at will.', 'approved', '2026-11-18T12:00:00Z'],
  ['artem', 'Bone Warden', 'Large', 'undead', 5, 16, 95, 'An ossuary guardian built from the bones of a hundred knights. It answers questions about the dead it is made of.', 'approved', '2026-11-24T12:00:00Z'],
  ['goblin42', 'Shadow Cat', 'Small', 'monstrosity', 1, 14, 18, 'A cat-shaped hole in the light. It steals one small shiny object from every party it meets.', 'approved', '2026-12-01T12:00:00Z'],
  ['goblin42', 'Rust Gremlin', 'Tiny', 'fey', 0.5, 12, 9, 'Lives in armour and eats it from the inside. Every hour in its company costs the fighter 1 AC.', 'pending', '2026-12-07T12:00:00Z'],
];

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

  // Migrations: databases made by earlier labs get the new columns
  const columnsOf = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
  const addColumn = (table, column, definition) => {
    if (columnsOf(table).includes(column)) return false;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    return true;
  };
  addColumn('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');      // Lab 6
  addColumn('users', 'is_blocked', 'INTEGER NOT NULL DEFAULT 0');    // course project
  addColumn('users', 'avatar', 'TEXT');
  const homebrewGotActions = addColumn('homebrew', 'actions', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('homebrew', 'image', 'TEXT');
  addColumn('homebrew', 'updated_at', 'TEXT');
  if (homebrewGotActions) {
    const setActions = db.prepare('UPDATE homebrew SET actions = ? WHERE name = ?');
    for (const [name, actions] of Object.entries(DEMO_ACTIONS)) setActions.run(JSON.stringify(actions), name);
  }
  addColumn('characters', 'image', 'TEXT');
  addColumn('characters', 'backstory', "TEXT NOT NULL DEFAULT ''");      // course project                          // course project: a portrait of the character
  // course project: the full stat block (speed, abilities, traits…) as one JSON column
  if (addColumn('homebrew', 'details', "TEXT NOT NULL DEFAULT '{}'")) {
    const setDetails = db.prepare("UPDATE homebrew SET details = ? WHERE name = ? AND details = '{}'");
    for (const [name, details] of Object.entries(DEMO_DETAILS)) setDetails.run(JSON.stringify(details), name);
  }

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

  // The site author is the administrator (if nobody is yet)
  if (db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1').get().n === 0) {
    db.prepare("UPDATE users SET is_admin = 1 WHERE username = 'artem'").run();
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM homebrew').get().n === 0) {
    const addHomebrew = db.prepare(`
      INSERT INTO homebrew (user_id, name, size, type, challenge_rating, armor_class, hit_points, description, status, created_at, actions, details)
      VALUES ((SELECT id FROM users WHERE username = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const row of DEMO_HOMEBREW) {
      if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(row[0])) {
        addHomebrew.run(...row, JSON.stringify(DEMO_ACTIONS[row[1]] ?? []), JSON.stringify(DEMO_DETAILS[row[1]] ?? {}));
      }
    }
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM characters').get().n === 0 && db.prepare("SELECT 1 FROM users WHERE username = 'artem'").get()) {
    const now = '2026-12-01T12:00:00Z';
    db.prepare(`
      INSERT INTO characters (user_id, name, race, class_name, level, armor_class, hit_points, speed, abilities, actions, notes, share_token, created_at, updated_at)
      VALUES ((SELECT id FROM users WHERE username = 'artem'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).run(
      'Thorin Ashbeard', 'Mountain Dwarf', 'Fighter', 5, 18, 49, 25,
      JSON.stringify({ strength: 18, dexterity: 12, constitution: 16, intelligence: 10, wisdom: 13, charisma: 8 }),
      JSON.stringify([
        { name: 'Warhammer', attackBonus: 7, damage: '1d8+4 bludgeoning', description: 'Two attacks per turn (Extra Attack).' },
        { name: 'Handaxe (thrown)', attackBonus: 7, damage: '1d6+4 slashing', description: 'Range 20/60 ft.' },
        { name: 'Second Wind', attackBonus: null, damage: '1d10+5 healing', description: 'Bonus action, once per short rest.' },
      ]),
      'Sworn enemy of the red dragon of Mount Cinder. Owes 40 gp to the Gilded Tankard.', now, now,
    );
  }

  return createQueries(db);
}

function createQueries(db) {
  const q = (sql) => db.prepare(sql);

  const statements = {
    userByName: q('SELECT id, username, email, role, is_admin, is_blocked, avatar, password_hash FROM users WHERE username = ?'),
    userById: q('SELECT id, username, email, role, is_admin, is_blocked, avatar, created_at FROM users WHERE id = ?'),
    setUserFlags: q('UPDATE users SET is_admin = ?, is_blocked = ? WHERE id = ?'),
    setAvatar: q('UPDATE users SET avatar = ? WHERE id = ?'),
    setUsername: q('UPDATE users SET username = ? WHERE id = ?'),
    passwordHashOf: q('SELECT password_hash FROM users WHERE id = ?'),
    deleteSessionsOf: q('DELETE FROM sessions WHERE user_id = ?'),
    stats: q(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE is_blocked = 1) AS blocked,
      (SELECT COUNT(*) FROM homebrew WHERE status = 'pending') AS pending,
      (SELECT COUNT(*) FROM homebrew WHERE status = 'approved') AS published,
      (SELECT COUNT(*) FROM comments) AS comments,
      (SELECT COUNT(*) FROM characters) AS characters`),
    listUsers: q(`
      SELECT users.id, users.username, users.email, users.role, users.is_admin, users.is_blocked, users.avatar, users.created_at,
             (SELECT COUNT(*) FROM comments WHERE comments.user_id = users.id) AS comments,
             (SELECT COUNT(*) FROM homebrew WHERE homebrew.user_id = users.id) AS homebrew
      FROM users ORDER BY users.created_at, users.id`),
    deleteUser: q('DELETE FROM users WHERE id = ?'),
    userByEmail: q('SELECT id FROM users WHERE email = ?'),
    insertUser: q('INSERT INTO users (username, email, role, password_hash) VALUES (?, ?, ?, ?)'),

    insertSession: q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: q(`
      SELECT users.id, users.username, users.role, users.is_admin, users.avatar FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.is_blocked = 0`),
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
    commentById: q('SELECT id, user_id, monster_index FROM comments WHERE id = ?'),
    deleteComment: q('DELETE FROM comments WHERE id = ?'),
    commentsByUser: q(`
      SELECT comments.id, comments.monster_index, comments.monster_name, comments.rating, comments.body,
             comments.created_at, users.username, comments.user_id
      FROM comments JOIN users ON users.id = comments.user_id
      WHERE comments.user_id = ?
      ORDER BY comments.created_at DESC, comments.id DESC LIMIT ? OFFSET ?`),
    countByUser: q('SELECT COUNT(*) AS n FROM comments WHERE user_id = ?'),
    allComments: q(`
      SELECT comments.id, comments.monster_index, comments.monster_name, comments.rating, comments.body,
             comments.created_at, users.username, comments.user_id
      FROM comments JOIN users ON users.id = comments.user_id
      ORDER BY comments.created_at DESC, comments.id DESC LIMIT ? OFFSET ?`),
    countAll: q('SELECT COUNT(*) AS n FROM comments'),

    homebrewList: q(`
      SELECT homebrew.*, users.username AS author FROM homebrew JOIN users ON users.id = homebrew.user_id
      WHERE (? IS NULL OR homebrew.status = ?) AND (? IS NULL OR homebrew.user_id = ?)
      ORDER BY homebrew.created_at DESC, homebrew.id DESC LIMIT ?`),
    homebrewById: q(`
      SELECT homebrew.*, users.username AS author FROM homebrew JOIN users ON users.id = homebrew.user_id
      WHERE homebrew.id = ?`),
    insertHomebrew: q(`
      INSERT INTO homebrew (user_id, name, size, type, challenge_rating, armor_class, hit_points, description, actions, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    reviewHomebrew: q('UPDATE homebrew SET status = ?, review_note = ?, reviewed_at = ? WHERE id = ?'),
    updateHomebrew: q(`
      UPDATE homebrew SET name = ?, size = ?, type = ?, challenge_rating = ?, armor_class = ?, hit_points = ?,
        description = ?, actions = ?, details = ?, status = 'pending', review_note = NULL, updated_at = ?
      WHERE id = ?`),
    setHomebrewImage: q('UPDATE homebrew SET image = ? WHERE id = ?'),

    charactersOf: q('SELECT * FROM characters WHERE user_id = ? ORDER BY updated_at DESC, id DESC'),
    characterById: q('SELECT characters.*, users.username AS owner FROM characters JOIN users ON users.id = characters.user_id WHERE characters.id = ?'),
    characterByToken: q('SELECT characters.*, users.username AS owner FROM characters JOIN users ON users.id = characters.user_id WHERE characters.share_token = ?'),
    insertCharacter: q(`
      INSERT INTO characters (user_id, name, race, class_name, level, armor_class, hit_points, speed, abilities, actions, notes, backstory, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateCharacter: q(`
      UPDATE characters SET name = ?, race = ?, class_name = ?, level = ?, armor_class = ?, hit_points = ?, speed = ?,
        abilities = ?, actions = ?, notes = ?, backstory = ?, updated_at = ?
      WHERE id = ?`),
    setShareToken: q('UPDATE characters SET share_token = ? WHERE id = ?'),
    setCharacterImage: q('UPDATE characters SET image = ? WHERE id = ?'),
    filesOfUser: q(`
      SELECT avatar AS file FROM users WHERE id = ? AND avatar IS NOT NULL
      UNION ALL SELECT image FROM homebrew WHERE user_id = ? AND image IS NOT NULL
      UNION ALL SELECT image FROM characters WHERE user_id = ? AND image IS NOT NULL`),
    deleteCharacter: q('DELETE FROM characters WHERE id = ?'),
    deleteHomebrew: q('DELETE FROM homebrew WHERE id = ?'),

    latestComments: q(`
      SELECT comments.id, comments.monster_index, comments.monster_name, comments.rating, comments.body,
             comments.created_at, users.username
      FROM comments JOIN users ON users.id = comments.user_id
      ORDER BY comments.created_at DESC, comments.id DESC
      LIMIT ?`),
    popular: q(`
      SELECT monster_index, monster_name, COUNT(*) AS votes, ROUND(AVG(rating), 1) AS average
      FROM comments WHERE monster_index NOT LIKE 'hb:%' GROUP BY monster_index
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
    commentById: (id) => statements.commentById.get(id) ?? null,
    deleteComment: (id) => statements.deleteComment.run(id).changes > 0,
    commentsByUser: (userId, limit, offset) => statements.commentsByUser.all(userId, limit, offset),
    countCommentsByUser: (userId) => statements.countByUser.get(userId).n,
    allComments: (limit, offset) => statements.allComments.all(limit, offset),
    countAllComments: () => statements.countAll.get().n,

    findUserById: (id) => statements.userById.get(id) ?? null,
    listUsers: () => statements.listUsers.all(),
    deleteUser: (id) => statements.deleteUser.run(id).changes > 0,

    listHomebrew: ({ status = null, userId = null, limit = 100 } = {}) =>
      statements.homebrewList.all(status, status, userId, userId, limit),
    homebrewById: (id) => statements.homebrewById.get(id) ?? null,
    createHomebrew: (userId, m) => Number(statements.insertHomebrew.run(
      userId, m.name, m.size, m.type, m.challenge_rating, m.armor_class, m.hit_points, m.description,
      JSON.stringify(m.actions ?? []), JSON.stringify(m.details ?? {}), new Date().toISOString(),
    ).lastInsertRowid),
    updateHomebrew: (id, m) => statements.updateHomebrew.run(
      m.name, m.size, m.type, m.challenge_rating, m.armor_class, m.hit_points, m.description,
      JSON.stringify(m.actions ?? []), JSON.stringify(m.details ?? {}), new Date().toISOString(), id,
    ),
    setHomebrewImage: (id, file) => statements.setHomebrewImage.run(file, id),

    setUserFlags: (id, { isAdmin, isBlocked }) => statements.setUserFlags.run(isAdmin ? 1 : 0, isBlocked ? 1 : 0, id),
    setAvatar: (id, file) => statements.setAvatar.run(file, id),
    setUsername: (id, username) => statements.setUsername.run(username, id),
    passwordHashOf: (id) => statements.passwordHashOf.get(id)?.password_hash ?? null,
    deleteSessionsOf: (userId) => statements.deleteSessionsOf.run(userId),
    stats: () => ({ ...statements.stats.get() }),

    charactersOf: (userId) => statements.charactersOf.all(userId),
    characterById: (id) => statements.characterById.get(id) ?? null,
    characterByToken: (token) => statements.characterByToken.get(token) ?? null,
    createCharacter: (userId, c) => {
      const now = new Date().toISOString();
      return Number(statements.insertCharacter.run(userId, c.name, c.race, c.class_name, c.level, c.armor_class, c.hit_points, c.speed,
        JSON.stringify(c.abilities), JSON.stringify(c.actions), c.notes, c.backstory ?? '', now, now).lastInsertRowid);
    },
    updateCharacter: (id, c) => statements.updateCharacter.run(c.name, c.race, c.class_name, c.level, c.armor_class, c.hit_points, c.speed,
      JSON.stringify(c.abilities), JSON.stringify(c.actions), c.notes, c.backstory ?? '', new Date().toISOString(), id),
    setShareToken: (id, token) => statements.setShareToken.run(token, id),
    setCharacterImage: (id, file) => statements.setCharacterImage.run(file, id),
    /** every uploaded picture of a user (avatar, Workshop monsters, characters) — to delete with the account */
    filesOfUser: (id) => statements.filesOfUser.all(id, id, id).map((row) => row.file),
    deleteCharacter: (id) => statements.deleteCharacter.run(id).changes > 0,
    reviewHomebrew: (id, status, note) => statements.reviewHomebrew.run(status, note, new Date().toISOString(), id).changes > 0,
    deleteHomebrew: (id) => statements.deleteHomebrew.run(id).changes > 0,
    popularMonsters: (limit) => statements.popular.all(limit),

    close: () => db.close(),
  };
}
