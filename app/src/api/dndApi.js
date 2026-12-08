// All communication with the external server lives here.
// D&D 5e API: https://www.dnd5eapi.co — free, no key, answers in JSON, allows CORS.

export const API_ROOT = 'https://www.dnd5eapi.co';
const MONSTERS = `${API_ROOT}/api/2014/monsters`;
export const DEFAULT_TIMEOUT = 8000; // ms

// Every challenge rating that exists in the SRD
export const CR_VALUES = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 24 }, (_, i) => i + 1), 30];

/** An error the UI knows how to explain. `kind` decides the title and the advice. */
export class ApiError extends Error {
  constructor(kind, message, status = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

/** Plain object for Redux (an Error instance is not serializable). */
export function toErrorPayload(error) {
  return {
    kind: error.kind ?? 'unknown',
    message: error.message || 'Something went wrong.',
    status: error.status ?? null,
  };
}

function httpError(status) {
  if (status === 404) return new ApiError('not-found', 'The server has nothing at this address (404). The monster name in the request is probably wrong.', status);
  if (status === 429) return new ApiError('rate-limit', 'Too many requests at once (429). Wait a few seconds and try again.', status);
  if (status >= 500) return new ApiError('server', `The server failed to answer (${status}). Try again a bit later.`, status);
  return new ApiError('http', `The server rejected the request (${status}).`, status);
}

/**
 * GET a URL and parse JSON.
 * - `signal`  lets the caller cancel the request (Redux Toolkit passes one into every thunk);
 * - `timeout` aborts a request that hangs for too long.
 * Any failure is turned into an ApiError with a `kind`.
 */
export async function getJson(url, { signal, timeout = DEFAULT_TIMEOUT } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeout);
  const cancel = () => controller.abort('cancelled');
  signal?.addEventListener('abort', cancel, { once: true });

  let response;
  let text;
  try {
    response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    text = await response.text();
  } catch {
    if (controller.signal.reason === 'timeout') {
      throw new ApiError('timeout', `The server did not answer within ${timeout / 1000} s.`);
    }
    if (controller.signal.aborted) {
      throw new ApiError('aborted', 'The request was cancelled.');
    }
    // fetch() rejects only when there is no HTTP answer at all: no internet, DNS error, CORS block
    throw new ApiError('network', 'Could not reach the server. Check your internet connection.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }

  if (!response.ok) throw httpError(response.status);

  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError('parse', 'The server sent an answer that is not valid JSON.');
  }
}

/** List of monsters, filtered on the server by challenge rating. */
export async function fetchMonsterList({ crMin, crMax }, options) {
  const ratings = CR_VALUES.filter((cr) => cr >= crMin && cr <= crMax);
  const url = ratings.length === CR_VALUES.length
    ? MONSTERS
    : `${MONSTERS}?challenge_rating=${ratings.join(',')}`;

  const data = await getJson(url, options);
  if (!data || !Array.isArray(data.results)) {
    throw new ApiError('data', 'The server answered, but the list of monsters is missing.');
  }
  return data.results.map(({ index, name }) => ({ index, name }));
}

/** Full stat block of one monster. */
export async function fetchMonster(index, options) {
  const data = await getJson(`${MONSTERS}/${encodeURIComponent(index)}`, options);
  if (!data || typeof data.name !== 'string') {
    throw new ApiError('data', 'The server answered, but the monster data is incomplete.');
  }
  return data;
}

/** Requests that fail on purpose — used by the "Test error handling" panel. */
export const BROKEN_REQUESTS = {
  'not-found': (options) => fetchMonster('no-such-monster', options),
  timeout: (options) => getJson(MONSTERS, { ...options, timeout: 1 }),
  network: (options) => getJson('https://no-such-server.invalid/api/monsters', options),
};

export const imageUrl = (path) => (path ? `${API_ROOT}${path}` : null);
