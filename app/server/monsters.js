// Monster data for server-rendered pages. The server asks the D&D 5e API itself
// (the same client code as the browser, src/api/dndApi.js) and keeps answers in memory,
// so the API is not asked again on every page view.

import fs from 'node:fs';
import { fetchMonster, fetchMonsterList } from '../src/api/dndApi.js';

const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const cache = new Map();           // key → { expires, promise }

function cached(key, load) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.promise;
  const promise = load();
  cache.set(key, { expires: Date.now() + TTL_MS, promise });
  promise.catch(() => cache.delete(key)); // a failed request is not remembered
  return promise;
}

export const getMonster = (index) => cached(`monster:${index}`, () => fetchMonster(index, { timeout: 8000 }));
export const getAllMonsters = () => cached('list', () => fetchMonsterList({ crMin: 0, crMax: 30 }, { timeout: 8000 }));

/** The same monster for the whole day (by the server's date), a new one tomorrow. */
export async function getMonsterOfTheDay(now = new Date()) {
  const list = await getAllMonsters();
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86_400_000);
  return getMonster(list[(day * 7919) % list.length].index);
}

/* ---------- Type & size index for the bestiary filters ----------
   The D&D API list has only names, so to filter by type and size the server reads every
   monster once (8 requests at a time), keeps a small table in memory and in a file,
   and rebuilds it once a week. */


const INDEX_TTL_MS = 7 * 24 * 60 * 60 * 1000;
let indexPromise = null;

async function buildIndex() {
  const list = await getAllMonsters();
  const items = new Array(list.length);
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const i = next++;
      const m = await getMonster(list[i].index);
      items[i] = { index: m.index, name: m.name, type: m.type, size: m.size, cr: m.challenge_rating };
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return { builtAt: new Date().toISOString(), items };
}

export function getMonsterIndex(file) {
  if (!indexPromise) {
    indexPromise = (async () => {
      try {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Date.now() - Date.parse(saved.builtAt) < INDEX_TTL_MS && Array.isArray(saved.items)) return saved;
      } catch { /* no file yet */ }
      const fresh = await buildIndex();
      fs.writeFileSync(file, JSON.stringify(fresh));
      return fresh;
    })();
    indexPromise.catch(() => { indexPromise = null; }); // try again next time
    // rebuild after a week
    indexPromise.then(() => setTimeout(() => { indexPromise = null; }, INDEX_TTL_MS).unref(), () => {});
  }
  return indexPromise;
}
