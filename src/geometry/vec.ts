import type { Vec } from './types.ts';

export const vec = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
/** z-component of the 3D cross product. Positive = clockwise on screen (y down). */
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const vlen = (a: Vec): number => Math.hypot(a.x, a.y);
export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

export function normalize(a: Vec): Vec {
  const l = vlen(a);
  return l === 0 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

export const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Direction of a vector in radians, (-PI, PI]. */
export const angleOf = (a: Vec): number => Math.atan2(a.y, a.x);

/** Signed turn from direction `a` to direction `b`, in (-PI, PI]. */
export const turnAngle = (a: Vec, b: Vec): number => Math.atan2(cross(a, b), dot(a, b));

export function rotateAround(p: Vec, center: Vec, angle: number): Vec {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * c - dy * s, y: center.y + dx * s + dy * c };
}
