import { useEffect, useState } from 'react';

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
