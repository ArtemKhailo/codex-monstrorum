// Codex Monstrorum web server (Lab 5).
//   npm run dev    → development: Vite compiles React on the fly, pages reload after edits
//   npm run build  → builds the browser code and the server renderer into dist/
//   npm start      → production: serves the built files from dist/
// Only Node's built-in modules are used: http, sqlite, crypto.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Node.js ${process.versions.node} is too old: the built-in SQLite needs Node 22.13 or newer.`);
  process.exit(1);
}

// node:sqlite prints an "experimental feature" warning on start — it is expected, hide just that one
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  if (String(warning).includes('SQLite')) return;
  emitWarning.call(process, warning, ...rest);
};

const { openDatabase } = await import('./db.js');
const { createRouter } = await import('./routes.js');
const { serveStatic } = await import('./http.js');
const { createUploads } = await import('./uploads.js');

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));
const PRODUCTION = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // all network interfaces: other devices in the network can open the site too
const DB_FILE = process.env.DB_FILE || path.join(APP_DIR, 'server', 'data', 'codex.db');

const DATA_DIR = path.dirname(DB_FILE);
const db = await openDatabase(DB_FILE);
const uploads = createUploads(path.join(DATA_DIR, 'uploads'));
db.deleteExpiredSessions();
setInterval(() => db.deleteExpiredSessions(), 60 * 60 * 1000).unref();

let handle = (req, res) => res.end();
const server = http.createServer((req, res) => handle(req, res));

let renderer;
let spaTemplate;
let fallback;
let closeVite = async () => {};

if (PRODUCTION) {
  const clientDir = path.join(APP_DIR, 'dist', 'client');
  const serverEntry = path.join(APP_DIR, 'dist', 'server', 'render.js');
  if (!fs.existsSync(serverEntry)) {
    console.error('No build found. Run "npm run build" first, then "npm start".');
    process.exit(1);
  }
  const module = await import(pathToFileURL(serverEntry).href);
  const template = fs.readFileSync(path.join(clientDir, 'spa.html'), 'utf8');
  renderer = async () => module;
  spaTemplate = async () => template;
  fallback = (req, res, next) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(clientDir, pathname, res)) return;
    next();
  };
} else {
  // Vite works as a part of our server: it compiles JSX, serves ../static and src/, and reloads modules after edits
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: APP_DIR,
    server: { middlewareMode: true, hmr: { server } },
    appType: 'custom',
  });
  closeVite = () => vite.close();
  renderer = () => vite.ssrLoadModule('/src/server/render.jsx');
  spaTemplate = async (url) => vite.transformIndexHtml(
    url,
    await fs.promises.readFile(path.join(APP_DIR, 'spa.html'), 'utf8'),
  );
  fallback = (req, res, next) => vite.middlewares(req, res, next);
}

handle = createRouter({ db, renderer, spaTemplate, fallback, uploads, dataDir: DATA_DIR });

server.listen(PORT, HOST, () => {
  console.log(`\n  Codex Monstrorum — ${PRODUCTION ? 'production' : 'development'} server`);
  console.log(`  This computer:  http://localhost:${PORT}/`);
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) console.log(`  Local network:  http://${address.address}:${PORT}/`);
    }
  }
  console.log(`  API docs:       http://localhost:${PORT}/api/docs`);
  console.log(`  Database:       ${path.relative(process.cwd(), DB_FILE) || DB_FILE}\n`);
});

// Ctrl + C: close connections, the database and Vite, then exit
const shutDown = async () => {
  setTimeout(() => process.exit(0), 1500).unref();
  server.closeAllConnections();
  server.close();
  await closeVite();
  db.close();
  process.exit(0);
};
process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
