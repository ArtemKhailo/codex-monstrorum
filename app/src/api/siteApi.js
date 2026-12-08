// Requests to OUR server's REST API (Lab 6) — the same idea as dndApi.js for the external API (Lab 4).

import { ApiError, DEFAULT_TIMEOUT } from './dndApi.js';

const STATUS_KINDS = { 400: 'http', 401: 'unauthorized', 403: 'forbidden', 404: 'not-found', 409: 'conflict', 422: 'validation', 429: 'rate-limit' };

/**
 * api('GET', '/api/homebrew') · api('POST', '/api/homebrew', { body: {...} }) · api('DELETE', '/api/comments/5')
 * Returns parsed JSON (or null for 204). Throws ApiError with .kind, .status and .fields (for forms).
 */
export async function api(method, url, { body, signal, timeout = DEFAULT_TIMEOUT } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeout);
  const cancel = () => controller.abort('cancelled');
  signal?.addEventListener('abort', cancel, { once: true });

  let response;
  let text;
  try {
    response = await fetch(url, {
      method,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    text = await response.text();
  } catch {
    if (controller.signal.reason === 'timeout') throw new ApiError('timeout', `The server did not answer within ${timeout / 1000} s.`);
    if (controller.signal.aborted) throw new ApiError('aborted', 'The request was cancelled.');
    throw new ApiError('network', 'Could not reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }

  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { throw new ApiError('parse', 'The server sent an answer that is not valid JSON.', response.status); }
  }
  if (!response.ok) {
    const kind = STATUS_KINDS[response.status] ?? (response.status >= 500 ? 'server' : 'http');
    const error = new ApiError(kind, data?.error?.message ?? `The server answered ${response.status}.`, response.status);
    error.fields = data?.error?.fields ?? {};
    throw error;
  }
  return data;
}
