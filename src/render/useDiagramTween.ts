import { useCallback, useEffect, useState } from 'react';
import type { Diagram } from '../model/types.ts';
import { TWEEN_MS, tweenProgress } from './tween.ts';
import type { Tween } from './tween.ts';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface DiagramTween {
  /** The running tween, or null. Pass with `now` to `animatedFrame`. */
  tween: Tween | null;
  /** Timestamp of the current animation frame. */
  now: number;
  /** Animate the view from `from` to `to`; jumps (no tween) under reduced motion. */
  start: (from: Diagram, to: Diagram) => void;
  /** End the running tween at once (the view shows the target). */
  finish: () => void;
}

/**
 * Drives a diagram tween with requestAnimationFrame. Only the view animates: the
 * caller has already put the target into history.
 */
export function useDiagramTween(duration = TWEEN_MS): DiagramTween {
  const [tween, setTween] = useState<Tween | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!tween) return;
    let raf = 0;
    const tick = (ts: number) => {
      // rAF timestamps and performance.now() share one timeline.
      if (tweenProgress(tween.start, ts, duration) >= 1) {
        setTween(null);
        return;
      }
      setNow(ts);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tween, duration]);

  const start = useCallback((from: Diagram, to: Diagram) => {
    if (from === to || prefersReducedMotion()) {
      setTween(null);
      return;
    }
    const t0 = performance.now();
    setNow(t0);
    setTween({ from, to, start: t0 });
  }, []);

  const finish = useCallback(() => setTween(null), []);

  return { tween, now, start, finish };
}
