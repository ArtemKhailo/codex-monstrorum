import { useCallback, useEffect, useState } from 'react';
import { api } from './api/siteApi.js';

/**
 * true while the element is inside the viewport extended by `rootMargin`
 * (e.g. "600px 0px" = 600 px above and below the screen). Uses IntersectionObserver,
 * so nothing runs on every scroll event.
 */
export function useInView(ref, rootMargin = '0px') {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, rootMargin]);

  return inView;
}

/** The value, but only after the user stopped changing it for `delay` ms. */
export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/**
 * GET from our API with loading / error states. `reload()` asks again.
 * Pass url = null to skip the request (e.g. when the user is not logged in).
 */
export function useApi(url) {
  const [state, setState] = useState({ status: url ? 'loading' : 'idle', data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();
    setState((previous) => ({ ...previous, status: 'loading', error: null }));
    api('GET', url, { signal: controller.signal })
      .then((data) => setState({ status: 'succeeded', data, error: null }))
      .catch((error) => {
        if (error.kind !== 'aborted') setState({ status: 'failed', data: null, error: { kind: error.kind, message: error.message } });
      });
    return () => controller.abort(); // leaving the page cancels the request
  }, [url, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

/** Sets the browser tab title for a page. */
export function useTitle(title) {
  useEffect(() => {
    document.title = `${title} — Codex Monstrorum`;
  }, [title]);
}
