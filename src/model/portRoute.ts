/**
 * A small orthogonal router between two ports. Used to draw (and export) an edge
 * whose ends are both bound and that has no layout route. Pure and deterministic.
 *
 * The route leaves `a` along `dirA` and enters `b` against `dirB`, each for at least
 * PORT_STUB px (unless the ports face each other on one line: then it is straight).
 * Candidates with at most four bends are built from the two stub ends: straight,
 * L (one corner), Z (a middle track), and U (a track beyond both nodes). A candidate
 * is valid if it turns only by 90°, leaves and enters in the right directions and
 * does not cross the inside of either node rectangle (when given). The cheapest
 * valid one wins (length + BEND_COST per bend); ties keep the first candidate.
 */
import type { Rect, Vec } from '../geometry/types.ts';

/** Minimum length (px) of the first and last segment of a routed edge. */
export const PORT_STUB = 16;
/** Extra cost of one bend, in px of length. */
const BEND_COST = 24;
const EPS = 1e-6;

const same = (a: Vec, b: Vec) => Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;

/** Drop repeated points and middle points of straight runs (keeps U-turns, so they can be rejected). */
function simplify(pts: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && same(prev, p)) continue;
    const prev2 = out[out.length - 2];
    if (prev && prev2) {
      const d1 = { x: prev.x - prev2.x, y: prev.y - prev2.y };
      const d2 = { x: p.x - prev.x, y: p.y - prev.y };
      const collinear = Math.abs(d1.x * d2.y - d1.y * d2.x) < EPS;
      const forward = d1.x * d2.x + d1.y * d2.y > 0;
      if (collinear && forward) {
        out[out.length - 1] = p;
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

const unit = (a: Vec, b: Vec): Vec => {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
};

/** Does the axis-aligned segment p–q pass through the open inside of `r`? */
function cutsRect(p: Vec, q: Vec, r: Rect): boolean {
  const x0 = r.x + EPS;
  const x1 = r.x + r.width - EPS;
  const y0 = r.y + EPS;
  const y1 = r.y + r.height - EPS;
  if (x1 <= x0 || y1 <= y0) return false;
  const minX = Math.min(p.x, q.x);
  const maxX = Math.max(p.x, q.x);
  const minY = Math.min(p.y, q.y);
  const maxY = Math.max(p.y, q.y);
  return minX < x1 && maxX > x0 && minY < y1 && maxY > y0;
}

function valid(pts: readonly Vec[], dirA: Vec, dirB: Vec, rects: readonly Rect[]): boolean {
  if (pts.length < 2) return false;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    if (Math.abs(p.x - q.x) > EPS && Math.abs(p.y - q.y) > EPS) return false; // diagonal
    if (i >= 2) {
      const d1 = unit(pts[i - 2]!, p);
      const d2 = unit(p, q);
      if (d1.x * d2.x + d1.y * d2.y < -0.5) return false; // U-turn on itself
    }
    // The first segment leaves its own node outward and the last one enters its
    // node: they may cross that node's bounding box (a parallelogram's slanted-side
    // port lies inside its box) but not the other node.
    const skip = (k: number) =>
      (k === 0 && i === 1) || (k === rects.length - 1 && i === pts.length - 1);
    if (rects.some((r, k) => !skip(k) && cutsRect(p, q, r))) return false;
  }
  const first = unit(pts[0]!, pts[1]!);
  const last = unit(pts[pts.length - 2]!, pts[pts.length - 1]!);
  return (
    first.x * dirA.x + first.y * dirA.y > 1 - EPS && last.x * -dirB.x + last.y * -dirB.y > 1 - EPS
  );
}

const cost = (pts: readonly Vec[]): number => {
  let len = 0;
  for (let i = 1; i < pts.length; i++)
    len += Math.abs(pts[i]!.x - pts[i - 1]!.x) + Math.abs(pts[i]!.y - pts[i - 1]!.y);
  return len + (pts.length - 2) * BEND_COST;
};

/**
 * Orthogonal polyline from port point `a` (outward direction `dirA`) to port point
 * `b` (outward direction `dirB`), both ends included. `rects` are the source and
 * target nodes' bounds (or one, for both ends on the same node); the route avoids
 * their inside, except that the first segment may cross the source's box and the
 * last the target's (ports on a parallelogram's slanted sides are inside its box). Falls back to the straight line [a, b]
 * if no candidate is valid (e.g. overlapping nodes).
 */
export function routeBetweenPorts(
  a: Vec,
  dirA: Vec,
  b: Vec,
  dirB: Vec,
  rects: readonly Rect[] = [],
): Vec[] {
  const s = { x: a.x + dirA.x * PORT_STUB, y: a.y + dirA.y * PORT_STUB };
  const t = { x: b.x + dirB.x * PORT_STUB, y: b.y + dirB.y * PORT_STUB };
  // Tracks beyond everything, for U-shaped routes.
  const xs = [a.x, b.x, ...rects.flatMap((r) => [r.x, r.x + r.width])];
  const ys = [a.y, b.y, ...rects.flatMap((r) => [r.y, r.y + r.height])];
  const left = Math.min(...xs) - PORT_STUB;
  const right = Math.max(...xs) + PORT_STUB;
  const top = Math.min(...ys) - PORT_STUB;
  const bottom = Math.max(...ys) + PORT_STUB;
  const mx = (s.x + t.x) / 2;
  const my = (s.y + t.y) / 2;
  const via = (...mid: Vec[]) => [a, s, ...mid, t, b];
  const candidates: Vec[][] = [
    [a, b],
    via(),
    // Z shapes first: on a tie with an L, the middle track looks balanced.
    via({ x: mx, y: s.y }, { x: mx, y: t.y }),
    via({ x: s.x, y: my }, { x: t.x, y: my }),
    via({ x: s.x, y: t.y }),
    via({ x: t.x, y: s.y }),
    via({ x: s.x, y: top }, { x: t.x, y: top }),
    via({ x: s.x, y: bottom }, { x: t.x, y: bottom }),
    via({ x: left, y: s.y }, { x: left, y: t.y }),
    via({ x: right, y: s.y }, { x: right, y: t.y }),
  ];
  // Stub ends on a perpendicular track: one extra corner on each side.
  for (const y of [top, bottom])
    candidates.push(via({ x: s.x, y }, { x: t.x, y }), via({ x: mx, y: s.y }, { x: mx, y }));
  for (const x of [left, right]) candidates.push(via({ x, y: s.y }, { x, y: t.y }));
  candidates.push(
    via({ x: s.x, y: top }, { x: right, y: top }, { x: right, y: t.y }),
    via({ x: s.x, y: top }, { x: left, y: top }, { x: left, y: t.y }),
    via({ x: s.x, y: bottom }, { x: right, y: bottom }, { x: right, y: t.y }),
    via({ x: s.x, y: bottom }, { x: left, y: bottom }, { x: left, y: t.y }),
    via({ x: left, y: s.y }, { x: left, y: top }, { x: t.x, y: top }),
    via({ x: right, y: s.y }, { x: right, y: top }, { x: t.x, y: top }),
    via({ x: left, y: s.y }, { x: left, y: bottom }, { x: t.x, y: bottom }),
    via({ x: right, y: s.y }, { x: right, y: bottom }, { x: t.x, y: bottom }),
  );
  let best: Vec[] | null = null;
  let bestCost = Infinity;
  for (const c of candidates) {
    const pts = simplify(c);
    if (!valid(pts, dirA, dirB, rects)) continue;
    // A bent route keeps both stubs at least PORT_STUB long.
    if (pts.length > 2) {
      const n = pts.length;
      const firstLen = Math.abs(pts[1]!.x - a.x) + Math.abs(pts[1]!.y - a.y);
      const lastLen = Math.abs(b.x - pts[n - 2]!.x) + Math.abs(b.y - pts[n - 2]!.y);
      if (firstLen < PORT_STUB - EPS || lastLen < PORT_STUB - EPS) continue;
    }
    const k = cost(pts);
    if (k < bestCost - EPS) {
      best = pts;
      bestCost = k;
    }
  }
  return best ?? (same(a, b) ? [a, { ...b }] : [a, b]);
}
