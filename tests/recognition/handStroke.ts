import type { Vec } from '../../src/geometry/types.ts';
import type { Stroke } from '../../src/input/types.ts';

/** Small seeded PRNG (mulberry32) so hand-made strokes are deterministic. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A hand-like stroke through `waypoints`: densified to ~`step` px, with a slow
 * perpendicular wobble and ±`jitter` px noise between the waypoints (the
 * waypoints themselves stay close to where they are). Timestamps from `t0`, ~10 ms apart.
 */
export function handStroke(
  id: string,
  waypoints: ReadonlyArray<readonly [number, number]>,
  opts: { seed?: number; jitter?: number; wobble?: number; step?: number; t0?: number } = {},
): Stroke {
  const rnd = prng(opts.seed ?? 7);
  const jitter = opts.jitter ?? 1.5;
  const wobble = opts.wobble ?? 3;
  const step = opts.step ?? 4;
  const pts: Vec[] = [];
  for (let k = 0; k < waypoints.length - 1; k++) {
    const [ax, ay] = waypoints[k]!;
    const [bx, by] = waypoints[k + 1]!;
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / step));
    const nx = -(by - ay) / (len || 1);
    const ny = (bx - ax) / (len || 1);
    const phase = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const s = i / n;
      // Wobble vanishes at the waypoints (sin(πs)), noise everywhere.
      const off = wobble * Math.sin(Math.PI * s) * Math.sin(2 * Math.PI * s + phase);
      pts.push({
        x: ax + (bx - ax) * s + nx * off + (rnd() * 2 - 1) * jitter,
        y: ay + (by - ay) * s + ny * off + (rnd() * 2 - 1) * jitter,
      });
    }
  }
  const [lx, ly] = waypoints[waypoints.length - 1]!;
  pts.push({ x: lx, y: ly });
  const t0 = opts.t0 ?? 1000;
  return {
    id,
    points: pts.map((p, i) => ({
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      t: t0 + i * 10,
    })),
  };
}
