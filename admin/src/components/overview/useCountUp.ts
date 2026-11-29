import { useEffect, useRef, useState } from 'react';

/**
 * Animates a numeric KPI smoothly on initial mount or update in real browsers
 * while staying deterministic in jsdom tests and respecting reduced motion.
 */
export function useCountUp(target: number, durationMs = 420): number {
  const isStaticEnv =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const shouldAnimate = !isStaticEnv && !prefersReduced && typeof requestAnimationFrame === 'function';
  const [displayValue, setDisplayValue] = useState(target);
  const prevTargetRef = useRef(target);

  useEffect(() => {
    if (!shouldAnimate) {
      return;
    }

    const fromValue = prevTargetRef.current === target ? 0 : prevTargetRef.current;
    prevTargetRef.current = target;

    if (fromValue === target) {
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const next = Math.round(fromValue + (target - fromValue) * eased);
      setDisplayValue(next);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, shouldAnimate]);

  return shouldAnimate ? displayValue : target;
}
