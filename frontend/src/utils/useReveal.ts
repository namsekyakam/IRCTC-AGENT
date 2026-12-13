import { useEffect, useRef } from 'react';

/**
 * Scroll reveal with one shared IntersectionObserver (no scroll listeners, no layout reads).
 * Elements with the `m-reveal` class fade and rise in the first time they come on screen.
 */
const canObserve = typeof window !== 'undefined' && 'IntersectionObserver' in window;
if (canObserve) document.documentElement.classList.add('m-js');

let observer: IntersectionObserver | null = null;
const getObserver = () => {
  if (!observer && canObserve) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            observer?.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
  }
  return observer;
};

/** Attach to a container: every `.m-reveal` inside it (and the container itself) is revealed on scroll. */
export function useReveal<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    const io = getObserver();
    if (!root) return;
    const targets = [root, ...Array.from(root.querySelectorAll<HTMLElement>('.m-reveal'))].filter(
      (el) => el.classList.contains('m-reveal') && !el.classList.contains('is-in'),
    );
    if (!io) {
      targets.forEach((el) => el.classList.add('is-in'));
      return;
    }
    targets.forEach((el) => io.observe(el));
    return () => targets.forEach((el) => io.unobserve(el));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
