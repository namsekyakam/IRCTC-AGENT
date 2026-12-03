import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';

// Three.js (~600 KB) is only downloaded once the scene is about to scroll into view,
// so the hero and search form render first and stay usable if WebGL never loads.
const InteractiveTrainCanvas = lazy(() =>
  import('./InteractiveTrainCanvas').then(m => ({ default: m.InteractiveTrainCanvas }))
);

function prefersStaticScene(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    window.matchMedia('(max-width: 767px)').matches
  );
}

const StaticFallback: React.FC = () => (
  <div
    className="relative w-full h-[320px] rounded-2xl overflow-hidden border"
    style={{ borderColor: 'var(--warm-border)' }}
  >
    <img
      src="/hero-train.jpg"
      alt=""
      aria-hidden="true"
      loading="lazy"
      className="absolute inset-0 w-full h-full object-cover"
    />
  </div>
);

export const LazyTrainScene: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const holderRef = useRef<HTMLDivElement>(null);
  const [isStatic] = useState(prefersStaticScene);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (isStatic || shouldLoad) return;
    const el = holderRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isStatic, shouldLoad]);

  if (isStatic) return null;

  return (
    <div ref={holderRef} className="min-h-[320px]" aria-label="Decorative 3D train scene">
      {shouldLoad ? (
        <ErrorBoundary fallback={<StaticFallback />}>
          <Suspense fallback={<div className="h-[320px] rounded-2xl animate-pulse" style={{ backgroundColor: 'var(--warm-border)' }} />}>
            <InteractiveTrainCanvas isDark={isDark} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </div>
  );
};
