// Monster data for server-rendered pages. The server asks the D&D 5e API itself
// (the same client code as the browser, src/api/dndApi.js) and keeps answers in memory,
// so the API is not asked again on every page view.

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
