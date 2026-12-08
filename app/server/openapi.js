// OpenAPI 3 description of the Codex Monstrorum REST API.
// Served as /api/openapi.json; /api/docs shows it in Swagger UI, where every request can be tried.

const json = (schema) => ({ 'application/json': { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const answer = (description, schema) => ({ description, ...(schema ? { content: json(schema) } : {}) });
const errorAnswer = (description) => answer(description, ref('Error'));

const E401 = errorAnswer('Not logged in');
const E403 = errorAnswer('Not allowed (e.g. not an administrator, or not your item)');
const E404 = errorAnswer('Not found');
const E422 = errorAnswer('Validation failed; `fields` says what is wrong with each field');

const pathParam = (name, description, schema = { type: 'string' }) => ({ name, in: 'path', required: true, description, schema });
const query = (name, description, schema, extra = {}) => ({ name, in: 'query', description, schema, ...extra });

const pageQuery = [
  query('page', 'Page number, from 1', { type: 'integer', minimum: 1, default: 1 }),
  query('perPage', 'Items per page (1–20)', { type: 'integer', minimum: 1, maximum: 20, default: 5 }),
];
const monsterIndex = pathParam('index', 'Monster index from the D&D 5e API', { type: 'string', example: 'adult-red-dragon' });
const numericId = (what) => pathParam('id', `${what} id`, { type: 'integer', example: 1 });
const auth = [{ session: [] }];

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Codex Monstrorum API',
    version: '1.0.0',
    description: 'REST API of the Codex Monstrorum D&D 5e bestiary (Lab 6). '
      + 'Log in with **POST /api/session** first (demo: `artem` / `dragon123`, an administrator); '
      + 'the browser then keeps the `sid` cookie and sends it with the next requests.',
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Session', description: 'Logging in and out' },
    { name: 'Users', description: 'Accounts' },
    { name: 'Comments', description: 'Ratings and comments on monsters' },
    { name: 'Monsters', description: 'Downloads of SRD monsters' },
    { name: 'Workshop', description: 'Monsters made by users; an administrator approves them' },
    { name: 'Characters', description: 'Character sheets: private to the owner, shareable by a read-only link' },
    { name: 'Admin', description: 'Statistics for the admin panel' },
  ],
  paths: {
    '/api/session': {
      get: { tags: ['Session'], summary: 'Who is logged in', responses: { 200: answer('The current user or null', { type: 'object', properties: { user: { ...ref('User'), nullable: true } } }) } },
      post: {
        tags: ['Session'], summary: 'Log in (sets the HttpOnly cookie `sid`)',
        requestBody: { required: true, content: json({ type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', example: 'artem' }, password: { type: 'string', format: 'password', example: 'dragon123' } } }) },
        responses: { 200: answer('Logged in', { type: 'object', properties: { user: ref('User') } }), 401: errorAnswer('Wrong username or password'), 403: errorAnswer('The account is blocked'), 422: E422, 429: errorAnswer('Too many failed attempts: wait 15 minutes') },
      },
      delete: { tags: ['Session'], summary: 'Log out', responses: { 204: answer('Logged out') } },
    },
    '/api/users': {
      post: {
        tags: ['Users'], summary: 'Create an account (and log in)',
        requestBody: { required: true, content: json({ type: 'object', required: ['username', 'email', 'password'], properties: { username: { type: 'string', pattern: '^[A-Za-z0-9_]{3,20}$' }, email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password', minLength: 8 }, role: { type: 'string', enum: ['dm', 'player', 'both'] } } }) },
        responses: { 201: answer('Created', { type: 'object', properties: { user: ref('User') } }), 422: E422 },
      },
      get: { tags: ['Users'], summary: 'All users (administrator)', security: auth, responses: { 200: answer('Users', { type: 'object', properties: { items: { type: 'array', items: ref('UserAdminView') } } }), 401: E401, 403: E403 } },
    },
    '/api/users/me': {
      patch: {
        tags: ['Users'], summary: 'Change your own username (the current password is required)', security: auth,
        requestBody: { required: true, content: json({ type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', pattern: '^[A-Za-z0-9_]{3,20}$', example: 'dragon_slayer' }, password: { type: 'string', format: 'password', description: 'Your current password' } } }) },
        responses: { 200: answer('Renamed', { type: 'object', properties: { user: ref('User') } }), 401: E401, 422: E422, 429: errorAnswer('Too many wrong passwords') },
      },
    },
    '/api/users/{id}': {
      patch: {
        tags: ['Users'], summary: 'Make / unmake an administrator, block / unblock (administrator)', security: auth, parameters: [numericId('User')],
        requestBody: { required: true, content: json({ type: 'object', properties: { isAdmin: { type: 'boolean' }, isBlocked: { type: 'boolean', description: 'A blocked user cannot log in and is logged out everywhere' } } }) },
        responses: { 200: answer('Updated', { type: 'object', properties: { item: { type: 'object', properties: { id: { type: 'integer' }, username: { type: 'string' }, isAdmin: { type: 'boolean' }, isBlocked: { type: 'boolean' } } } } }), 401: E401, 403: E403, 404: E404, 409: errorAnswer('You cannot change yourself') },
      },
      delete: { tags: ['Users'], summary: 'Delete a user with all their comments and monsters (administrator)', security: auth, parameters: [numericId('User')], responses: { 204: answer('Deleted'), 401: E401, 403: E403, 404: E404, 409: errorAnswer('You cannot delete yourself') } },
    },
    '/api/username-available': {
      get: { tags: ['Users'], summary: 'Is this username free? (used by the sign-up form)', parameters: [query('username', 'Wanted username', { type: 'string' }, { required: true, example: 'new_hero' })], responses: { 200: answer('Result', { type: 'object', properties: { username: { type: 'string' }, valid: { type: 'boolean' }, available: { type: 'boolean' } } }) } },
    },
    '/api/monsters/{index}/comments': {
      get: { tags: ['Comments'], summary: 'Comments of a monster, a page at a time (JSON)', parameters: [monsterIndex, ...pageQuery], responses: { 200: answer('A page of comments', ref('CommentPage')), 400: errorAnswer('Bad index') } },
      post: {
        tags: ['Comments'], summary: 'Add a comment with a rating', security: auth, parameters: [monsterIndex],
        requestBody: { required: true, content: json({ type: 'object', required: ['rating', 'body'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 }, body: { type: 'string', maxLength: 1000, example: 'Great boss for level 12.' } } }) },
        responses: { 201: answer('Created; `html` is the ready <li> for the page', { type: 'object', properties: { comment: ref('Comment'), html: { type: 'string' }, total: { type: 'integer' }, average: { type: 'number' } } }), 401: E401, 404: E404, 422: E422 },
      },
    },
    '/api/monsters/{index}/comments.html': {
      get: {
        tags: ['Comments'], summary: 'The same comments as a ready piece of HTML (<li> items)', parameters: [monsterIndex, ...pageQuery],
        responses: { 200: { description: 'HTML fragment. Headers X-Page, X-Total-Pages, X-Total-Count tell where the list ends.', headers: { 'X-Total-Pages': { schema: { type: 'integer' } }, 'X-Total-Count': { schema: { type: 'integer' } } }, content: { 'text/html': { schema: { type: 'string' } } } } },
      },
    },
    '/api/monsters/{index}/export': {
      get: {
        tags: ['Monsters'], summary: 'Download the stat block as a file', parameters: [monsterIndex, query('format', 'json (default) or md (Markdown text)', { type: 'string', enum: ['json', 'md'], default: 'json' })],
        responses: { 200: { description: 'A file (Content-Disposition: attachment)', content: { 'application/json': { schema: { type: 'object' } }, 'text/markdown': { schema: { type: 'string' } } } }, 404: E404, 502: errorAnswer('The D&D 5e API did not answer') },
      },
    },
    '/api/comments': {
      get: { tags: ['Comments'], summary: 'My comments (`author=me`) or everybody’s (administrator)', security: auth, parameters: [query('author', 'Use "me" for your own comments', { type: 'string', enum: ['me'] }), ...pageQuery], responses: { 200: answer('A page of comments', ref('CommentPage')), 401: E401, 403: E403 } },
    },
    '/api/comments/{id}': {
      delete: { tags: ['Comments'], summary: 'Delete a comment (yours, or any for an administrator)', security: auth, parameters: [numericId('Comment')], responses: { 200: answer('Deleted; new rating summary of the monster', { type: 'object', properties: { deleted: { type: 'integer' }, total: { type: 'integer' }, average: { type: 'number', nullable: true } } }), 401: E401, 403: E403, 404: E404 } },
    },
    '/api/homebrew': {
      get: {
        tags: ['Workshop'], summary: 'Workshop monsters: approved ones for everybody, `mine=1` for your own, other statuses for an administrator',
        parameters: [query('status', 'Filter by moderation status', { type: 'string', enum: ['approved', 'pending', 'rejected'] }), query('mine', '1 = only my monsters (any status)', { type: 'string', enum: ['1'] })],
        responses: { 200: answer('Monsters', { type: 'object', properties: { items: { type: 'array', items: ref('Homebrew') } } }), 401: E401, 403: E403 },
      },
      post: { tags: ['Workshop'], summary: 'Submit a new monster (it waits for moderation)', security: auth, requestBody: { required: true, content: json(ref('HomebrewInput')) }, responses: { 201: answer('Created with status "pending"', { type: 'object', properties: { item: ref('Homebrew') } }), 401: E401, 422: E422 } },
    },
    '/api/homebrew/{id}': {
      get: { tags: ['Workshop'], summary: 'One Workshop monster', parameters: [numericId('Monster')], responses: { 200: answer('The monster', { type: 'object', properties: { item: ref('Homebrew') } }), 404: E404 } },
      patch: {
        tags: ['Workshop'], summary: 'Moderate: approve or reject (administrator)', security: auth, parameters: [numericId('Monster')],
        requestBody: { required: true, content: json({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['approved', 'rejected', 'pending'] }, note: { type: 'string', description: 'Required when rejecting: the reason shown to the author' } } }) },
        responses: { 200: answer('Updated', { type: 'object', properties: { item: ref('Homebrew') } }), 401: E401, 403: E403, 404: E404, 422: E422 },
      },
      put: { tags: ['Workshop'], summary: 'Edit your monster (it goes back to moderation)', security: auth, parameters: [numericId('Monster')], requestBody: { required: true, content: json(ref('HomebrewInput')) }, responses: { 200: answer('Updated, status "pending"', { type: 'object', properties: { item: ref('Homebrew') } }), 401: E401, 403: E403, 404: E404, 422: E422 } },
      delete: { tags: ['Workshop'], summary: 'Delete (author or administrator)', security: auth, parameters: [numericId('Monster')], responses: { 204: answer('Deleted'), 401: E401, 403: E403, 404: E404 } },
    },
    '/api/homebrew/{id}/export': {
      get: { tags: ['Workshop'], summary: 'Download a Workshop monster as a JSON file (D&D 5e API field names, can be imported back) or Markdown', parameters: [numericId('Monster'), query('format', 'json (default) or md', { type: 'string', enum: ['json', 'md'] })], responses: { 200: { description: 'A file', content: { 'application/json': { schema: { type: 'object' } }, 'text/markdown': { schema: { type: 'string' } } } }, 400: errorAnswer('Unknown format'), 404: E404 } },
    },
    '/api/homebrew/{id}/image': {
      put: { tags: ['Workshop'], summary: 'Upload or replace the picture (author or administrator)', security: auth, parameters: [numericId('Monster')], requestBody: { required: true, content: { 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/jpeg': { schema: { type: 'string', format: 'binary' } }, 'image/webp': { schema: { type: 'string', format: 'binary' } } } }, responses: { 200: answer('Updated', { type: 'object', properties: { item: ref('Homebrew') } }), 401: E401, 403: E403, 404: E404, 413: errorAnswer('Larger than 1 MB'), 415: errorAnswer('Not a PNG, JPEG or WebP picture') } },
      delete: { tags: ['Workshop'], summary: 'Remove the picture', security: auth, parameters: [numericId('Monster')], responses: { 204: answer('Removed'), 401: E401, 403: E403, 404: E404 } },
    },
    '/api/homebrew/{id}/comments': {
      get: { tags: ['Workshop'], summary: 'Comments of a Workshop monster', parameters: [numericId('Monster'), ...pageQuery], responses: { 200: answer('A page of comments', ref('CommentPage')), 404: E404 } },
      post: { tags: ['Workshop'], summary: 'Comment and rate a published Workshop monster', security: auth, parameters: [numericId('Monster')], requestBody: { required: true, content: json({ type: 'object', required: ['rating', 'body'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, body: { type: 'string', maxLength: 1000 } } }) }, responses: { 201: answer('Created', { type: 'object', properties: { comment: ref('Comment'), total: { type: 'integer' }, average: { type: 'number' } } }), 401: E401, 404: E404, 422: E422 } },
    },
    '/api/characters': {
      get: { tags: ['Characters'], summary: 'My characters', security: auth, responses: { 200: answer('Characters', { type: 'object', properties: { items: { type: 'array', items: ref('Character') } } }), 401: E401 } },
      post: { tags: ['Characters'], summary: 'Create a character', security: auth, requestBody: { required: true, content: json(ref('CharacterInput')) }, responses: { 201: answer('Created', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 422: E422 } },
    },
    '/api/characters/{id}': {
      get: { tags: ['Characters'], summary: 'One of my characters', security: auth, parameters: [numericId('Character')], responses: { 200: answer('The character', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404 } },
      put: { tags: ['Characters'], summary: 'Replace the character with a new version', security: auth, parameters: [numericId('Character')], requestBody: { required: true, content: json(ref('CharacterInput')) }, responses: { 200: answer('Updated', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404, 422: E422 } },
      delete: { tags: ['Characters'], summary: 'Delete the character', security: auth, parameters: [numericId('Character')], responses: { 204: answer('Deleted'), 401: E401, 404: E404 } },
    },
    '/api/characters/{id}/image': {
      put: { tags: ['Characters'], summary: 'Upload or replace the portrait (the picture file is the request body)', security: auth, parameters: [numericId('Character')], requestBody: { required: true, content: { 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/jpeg': { schema: { type: 'string', format: 'binary' } }, 'image/webp': { schema: { type: 'string', format: 'binary' } } } }, responses: { 200: answer('Updated', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404, 413: errorAnswer('Larger than 1 MB'), 415: errorAnswer('Not a PNG, JPEG or WebP picture') } },
      delete: { tags: ['Characters'], summary: 'Remove the portrait', security: auth, parameters: [numericId('Character')], responses: { 200: answer('Updated', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404 } },
    },
    '/api/characters/{id}/share': {
      post: { tags: ['Characters'], summary: 'Turn on the read-only link (shareUrl)', security: auth, parameters: [numericId('Character')], responses: { 200: answer('shareUrl is set', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404 } },
      delete: { tags: ['Characters'], summary: 'Turn the link off (the old link stops working)', security: auth, parameters: [numericId('Character')], responses: { 200: answer('shareUrl is null', { type: 'object', properties: { item: ref('Character') } }), 401: E401, 404: E404 } },
    },
    '/api/characters/{id}/export': {
      get: { tags: ['Characters'], summary: 'Download the character as a JSON file', security: auth, parameters: [numericId('Character')], responses: { 200: { description: 'JSON file', content: { 'application/json': { schema: ref('CharacterInput') } } }, 401: E401, 404: E404 } },
    },
    '/api/shared/characters/{token}': {
      get: { tags: ['Characters'], summary: 'A shared character (read-only, no login needed)', parameters: [pathParam('token', 'The key from shareUrl')], responses: { 200: answer('The character', { type: 'object', properties: { item: ref('Character') } }), 404: E404 } },
    },
    '/api/users/me/avatar': {
      put: { tags: ['Users'], summary: 'Upload my avatar', security: auth, requestBody: { required: true, content: { 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/jpeg': { schema: { type: 'string', format: 'binary' } }, 'image/webp': { schema: { type: 'string', format: 'binary' } } } }, responses: { 200: answer('Updated', { type: 'object', properties: { user: ref('User') } }), 401: E401, 413: errorAnswer('Larger than 1 MB'), 415: errorAnswer('Not a picture') } },
      delete: { tags: ['Users'], summary: 'Remove my avatar', security: auth, responses: { 200: answer('Removed', { type: 'object', properties: { user: ref('User') } }), 401: E401 } },
    },
    '/api/admin/stats': {
      get: { tags: ['Admin'], summary: 'Counters for the admin panel', security: auth, responses: { 200: answer('Counters', { type: 'object', properties: { users: { type: 'integer' }, blocked: { type: 'integer' }, pending: { type: 'integer' }, published: { type: 'integer' }, comments: { type: 'integer' }, characters: { type: 'integer' } } }), 401: E401, 403: E403 } },
    },
    '/api/monster-index': {
      get: { tags: ['Monsters'], summary: 'Type, size and CR of every SRD monster (for the bestiary filters; the first call can take a few seconds)', responses: { 200: answer('The index', { type: 'object', properties: { builtAt: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { index: { type: 'string' }, name: { type: 'string' }, type: { type: 'string' }, size: { type: 'string' }, cr: { type: 'number' } } } } } }), 502: errorAnswer('The D&D 5e API did not answer') } },
    },
    '/uploads/{file}': {
      get: { tags: ['Workshop'], summary: 'An uploaded picture', parameters: [pathParam('file', 'File name from `image` or `avatar`')], responses: { 200: { description: 'The picture', content: { 'image/*': { schema: { type: 'string', format: 'binary' } } } }, 404: E404 } },
    },
  },
  components: {
    securitySchemes: {
      session: { type: 'apiKey', in: 'cookie', name: 'sid', description: 'Set automatically by POST /api/session' },
    },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string', example: 'validation' }, message: { type: 'string' }, fields: { type: 'object', additionalProperties: { type: 'string' } } } } } },
      User: { type: 'object', properties: { id: { type: 'integer' }, username: { type: 'string' }, role: { type: 'string', enum: ['dm', 'player', 'both'] }, isAdmin: { type: 'boolean' }, avatar: { type: 'string', nullable: true } } },
      UserAdminView: { allOf: [ref('User'), { type: 'object', properties: { email: { type: 'string' }, isBlocked: { type: 'boolean' }, createdAt: { type: 'string' }, comments: { type: 'integer' }, homebrew: { type: 'integer' } } }] },
      Comment: { type: 'object', properties: { id: { type: 'integer' }, author: { type: 'string' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, body: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' }, monster: { type: 'object', properties: { index: { type: 'string' }, name: { type: 'string' } } }, canDelete: { type: 'boolean' } } },
      CommentPage: { type: 'object', properties: { page: { type: 'integer' }, perPage: { type: 'integer' }, totalPages: { type: 'integer' }, total: { type: 'integer' }, average: { type: 'number', nullable: true }, items: { type: 'array', items: ref('Comment') } } },
      Action: { type: 'object', required: ['name'], properties: { name: { type: 'string', example: 'Bite' }, attackBonus: { type: 'integer', nullable: true, example: 5 }, damage: { type: 'string', example: '2d6+3 piercing', description: 'Dice formula; several parts are separated by ";"' }, description: { type: 'string' } } },
      CharacterInput: { type: 'object', required: ['name', 'race', 'className', 'level', 'armorClass', 'hitPoints', 'speed', 'abilities'], properties: { name: { type: 'string', example: 'Thorin Ashbeard' }, race: { type: 'string', example: 'Mountain Dwarf' }, className: { type: 'string', example: 'Fighter' }, level: { type: 'integer', minimum: 1, maximum: 20 }, armorClass: { type: 'integer' }, hitPoints: { type: 'integer' }, speed: { type: 'integer', example: 25 }, abilities: { type: 'object', properties: Object.fromEntries(['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((k) => [k, { type: 'integer', minimum: 1, maximum: 30 }])) }, actions: { type: 'array', items: ref('Action') }, notes: { type: 'string', maxLength: 20000 }, backstory: { type: 'string', maxLength: 20000, example: 'Exiled from the Iron Hills after the fall of his clan…' } } },
      Character: { allOf: [ref('CharacterInput'), { type: 'object', properties: { id: { type: 'integer' }, owner: { type: 'string' }, shareUrl: { type: 'string', nullable: true }, image: { type: 'string', nullable: true, example: '/uploads/character-1-3f9a0c1d2e4b5a6c.webp' }, canEdit: { type: 'boolean' }, createdAt: { type: 'string' }, updatedAt: { type: 'string' } } }] },
      Feature: { type: 'object', required: ['name', 'description'], properties: { name: { type: 'string', maxLength: 60, example: 'Amphibious' }, description: { type: 'string', maxLength: 1000, example: 'The creature can breathe air and water.' } } },
      HomebrewDetails: {
        type: 'object', description: 'The rest of the stat block; every part is optional (abilities default to 10, speed to 30 ft.). Actions + traits + reactions + legendary actions: up to 30 entries in all.',
        properties: {
          alignment: { type: 'string', maxLength: 40, example: 'neutral evil' },
          armorType: { type: 'string', maxLength: 40, example: 'natural armor' },
          hitDice: { type: 'string', pattern: '^\\d{1,2}d(4|6|8|10|12|20)([+-]\\d{1,3})?$', example: '10d8+10' },
          speed: { type: 'object', properties: { walk: { type: 'integer', example: 30 }, fly: { type: 'integer', example: 0 }, swim: { type: 'integer', example: 30 }, climb: { type: 'integer', example: 0 }, burrow: { type: 'integer', example: 0 }, hover: { type: 'boolean' } } },
          abilities: { type: 'object', properties: Object.fromEntries(['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((k) => [k, { type: 'integer', minimum: 1, maximum: 30, example: 14 }])) },
          savingThrows: { type: 'array', items: { type: 'string', enum: ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] }, description: 'Proficient saves; the bonus is counted from the ability and the CR' },
          skills: { type: 'string', maxLength: 200, example: 'Perception +4, Stealth +3' },
          damageVulnerabilities: { type: 'string', maxLength: 200 },
          damageResistances: { type: 'string', maxLength: 200, example: 'cold, poison' },
          damageImmunities: { type: 'string', maxLength: 200 },
          conditionImmunities: { type: 'string', maxLength: 200, example: 'charmed' },
          senses: { type: 'string', maxLength: 200, example: 'darkvision 60 ft.', description: 'Passive Perception is added automatically' },
          languages: { type: 'string', maxLength: 200, example: 'Common, Sylvan' },
          traits: { type: 'array', items: ref('Feature') },
          reactions: { type: 'array', items: ref('Feature') },
          legendaryActions: { type: 'array', items: ref('Feature') },
        },
      },
      HomebrewInput: { type: 'object', required: ['name', 'size', 'type', 'challenge_rating', 'armor_class', 'hit_points', 'description'], properties: { name: { type: 'string', example: 'Rust Gremlin' }, size: { type: 'string', enum: ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'] }, type: { type: 'string', example: 'fey' }, challenge_rating: { type: 'number', example: 0.5 }, armor_class: { type: 'integer', example: 12 }, hit_points: { type: 'integer', example: 9 }, description: { type: 'string', example: 'Lives in armour and eats it from the inside.' }, actions: { type: 'array', items: ref('Action') }, details: ref('HomebrewDetails') } },
      Homebrew: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, size: { type: 'string' }, type: { type: 'string' }, challengeRating: { type: 'number' }, armorClass: { type: 'integer' }, hitPoints: { type: 'integer' }, description: { type: 'string' }, author: { type: 'string' }, actions: { type: 'array', items: ref('Action') }, details: ref('HomebrewDetails'), image: { type: 'string', nullable: true }, status: { type: 'string', enum: ['pending', 'approved', 'rejected'] }, reviewNote: { type: 'string', nullable: true }, createdAt: { type: 'string' }, canEdit: { type: 'boolean' }, canDelete: { type: 'boolean' } } },
    },
  },
};

// Swagger UI from a CDN: the page needs internet in the browser (like the D&D API itself)
export const swaggerPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>API docs — Codex Monstrorum</title>
  <link rel="icon" href="/images/favicon.png" type="image/png">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
  <style>body { margin: 0; } .topbar-note { padding: 10px 20px; font: 14px sans-serif; background: #33160e; color: #f5e6cf; } .topbar-note a { color: #e39a72; }</style>
</head>
<body>
  <p class="topbar-note">Codex Monstrorum REST API · <a href="/">back to the site</a> · raw spec: <a href="/api/openapi.json">/api/openapi.json</a></p>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger-ui', withCredentials: true, tryItOutEnabled: true });
  </script>
</body>
</html>`;
