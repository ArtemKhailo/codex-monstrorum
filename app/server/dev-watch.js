// "npm run dev": starts the server and restarts it when its code changes.
// node --watch is not used: it also reacts to Vite's temporary files in node_modules
// (a new one on every start → endless restarts) and would react to the database in server/data.
// React pages do not need this: Vite updates them in the browser by itself.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WATCHED = ['server', 'src/utils', 'src/api'];          // code that Node itself runs
const IGNORED = /(^|[\\/])data([\\/]|$)/;                    // server/data: database, uploads, monster index
const CODE = /\.(js|jsx|mjs|json)$/;

let child = null;
let timer = null;

function start() {
  child = spawn(process.execPath, ['server/index.js', ...process.argv.slice(2)], { cwd: APP, stdio: 'inherit' });
}

function restart(file) {
  clearTimeout(timer);
  // an editor often saves in several steps: wait until it is done
  timer = setTimeout(() => {
    console.log(`\n  ${file} changed — restarting the server…`);
    if (child && child.exitCode === null && child.signalCode === null) {
      child.once('exit', start); // the port is free only after the old server has stopped
      child.kill();
    } else {
      start();
    }
  }, 300);
}

for (const dir of WATCHED) {
  fs.watch(path.join(APP, dir), { recursive: true }, (event, file) => {
    if (!file || IGNORED.test(file) || !CODE.test(file)) return;
    restart(path.join(dir, file));
  });
}

process.on('SIGINT', () => {
  child?.kill();
  process.exit(0);
});

start();
