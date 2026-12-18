/**
 * Smart alignment guides. Pure. While a box is moved, resized or placed by hand
 * it snaps to the lines of other boxes (left, center, right; top, middle,
 * bottom), to equal gaps between neighbours in a row or a column, and (when
 * resized) to the width or height of another box. The result also lists what to
 * draw: the guide lines, the equal gaps and the equal sizes.
 *
 * Each axis snaps on its own, to the closest candidate within the threshold.
 * Ties prefer center-to-center, then edge-to-edge, then center-to-edge, then an
 * equal gap. The threshold is in screen px; a zoom factor (`scale`) divides it.
 */
import type { Rect } from '../geometry/types.ts';
import { freeTextBox } from '../model/freeText.ts';
import { resizeBounds } from '../model/resize.ts';
import type { ResizeHandle } from '../model/resize.ts';
import type { ElementIds } from '../model/selection.ts';
import type { Diagram } from '../model/types.ts';

/** Snap distance in screen px. */
export const SNAP_DISTANCE = 6;
/** Two lines closer than this count as aligned (for the guides drawn). */
const EPS = 0.01;
/** Gaps smaller than this are not shown as equal spacing. */
const MIN_GAP = 1;
/** At most this many equal gaps are followed along a row or a column. */
const MAX_CHAIN = 8;

/** `x`: vertical lines, widths and gaps along x; `y`: the same turned 90°. */
export type Axis = 'x' | 'y';

/**
 * A guide line. For axis `x` it is the vertical line x = `pos` from y = `from`
 * to y = `to`; `marks` are the y of the alignment points on it (corners on an
 * edge line, centers on a center line). Axis `y` swaps x and y.
 */
export interface Guide {
  axis: Axis;
  pos: number;
  from: number;
  to: number;
  marks: number[];
}

/** One gap between two boxes. For axis `x`: from x = `from` to x = `to` at y = `at`. */
export interface GapSegment {
  from: number;
  to: number;
  at: number;
}

/** Equal gaps along an axis: every segment is `gap` long. */
export interface Spacing {
  axis: Axis;
  gap: number;
  segments: GapSegment[];
}

/** Boxes of the same width (axis `x`) or height (axis `y`); the first is the resized one. */
export interface SizeMatch {
  axis: Axis;
  size: number;
  rects: Rect[];
}

export interface SnapGuides {
  guides: Guide[];
  spacings: Spacing[];
  sizes: SizeMatch[];
}

export const NO_GUIDES: SnapGuides = { guides: [], spacings: [], sizes: [] };

export const hasGuides = (g: SnapGuides | null | undefined): g is SnapGuides =>
  !!g && g.guides.length + g.spacings.length + g.sizes.length > 0;

export interface SnapOptions {
  /** False (the preference is off, or Alt is held): no snapping and no guides. */
  enabled?: boolean;
  /** Snap distance in screen px (SNAP_DISTANCE). */
  threshold?: number;
  /** Zoom factor of the canvas (1 now); the threshold is divided by it. */
  scale?: number;
}

export interface MoveSnap {
  /** Correction to add to the move. */
  dx: number;
  dy: number;
  /** The box after snapping. */
  rect: Rect;
  guides: SnapGuides;
}

export interface ResizeSnap {
  /** The handle offset to use instead of the pointer offset. */
  dx: number;
  dy: number;
  /** The resized box (resizeBounds of the snapped offset). */
  rect: Rect;
  guides: SnapGuides;
}

// --- One axis at a time ------------------------------------------------------------

/** A box seen along one axis: `lo`/`hi` on the axis, `plo`/`phi` across it. */
interface Span {
  lo: number;
  hi: number;
  plo: number;
  phi: number;
}

const span = (r: Rect, axis: Axis): Span =>
  axis === 'x'
    ? { lo: r.x, hi: r.x + r.width, plo: r.y, phi: r.y + r.height }
    : { lo: r.y, hi: r.y + r.height, plo: r.x, phi: r.x + r.width };

const mid = (s: Span) => (s.lo + s.hi) / 2;
const pmid = (s: Span) => (s.plo + s.phi) / 2;
const size = (s: Span) => s.hi - s.lo;
const overlapsAcross = (a: Span, b: Span) => a.plo < b.phi && a.phi > b.plo;

type LineName = 'lo' | 'mid' | 'hi';
const LINES: readonly LineName[] = ['lo', 'mid', 'hi'];
const lineAt = (s: Span, l: LineName) => (l === 'lo' ? s.lo : l === 'hi' ? s.hi : mid(s));

/** Tie order: center-to-center, edge-to-edge, center-to-edge, equal gap / size. */
const RANK = { center: 0, edge: 1, mixed: 2, gap: 3, size: 3 } as const;
const lineRank = (a: LineName, b: LineName) =>
  a === 'mid' && b === 'mid' ? RANK.center : a !== 'mid' && b !== 'mid' ? RANK.edge : RANK.mixed;

interface Candidate {
  delta: number;
  rank: number;
}

/** Collects candidates and keeps the best one within `limit`. */
function picker(limit: number) {
  let best: Candidate | null = null;
  return {
    offer(delta: number, rank: number) {
      const d = Math.abs(delta);
      if (!(d <= limit + 1e-9)) return;
      if (!best) best = { delta, rank };
      else {
        const b = Math.abs(best.delta);
        if (d < b - 1e-9 || (d <= b + 1e-9 && rank < best.rank)) best = { delta, rank };
      }
    },
    get best(): Candidate | null {
      return best;
    },
  };
}

/** The nearest box before `s` along the axis in the same row (overlapping across). */
function before(s: Span, ts: readonly Span[], slack: number): Span | null {
  let found: Span | null = null;
  for (const t of ts)
    if (t.hi <= s.lo + slack && t.lo < s.lo && overlapsAcross(t, s) && (!found || t.hi > found.hi))
      found = t;
  return found;
}

/** The nearest box after `s` along the axis in the same row. */
function after(s: Span, ts: readonly Span[], slack: number): Span | null {
  let found: Span | null = null;
  for (const t of ts)
    if (t.lo >= s.hi - slack && t.hi > s.hi && overlapsAcross(t, s) && (!found || t.lo < found.lo))
      found = t;
  return found;
}

/** Best correction of a moved box along one axis. */
function moveCandidate(m: Span, ts: readonly Span[], limit: number): Candidate | null {
  const pick = picker(limit);
  for (const t of ts)
    for (const tl of LINES)
      for (const ml of LINES) pick.offer(lineAt(t, tl) - lineAt(m, ml), lineRank(tl, ml));

  // Equal gaps with the nearest neighbours in the row.
  const w = size(m);
  const left = before(m, ts, limit);
  const right = after(m, ts, limit);
  if (left && right) {
    const lo = (left.hi + right.lo - w) / 2;
    if (lo >= left.hi) pick.offer(lo - m.lo, RANK.gap);
  }
  if (left) {
    const prev = before(left, ts, EPS);
    const gap = prev ? left.lo - prev.hi : 0;
    if (gap >= MIN_GAP) pick.offer(left.hi + gap - m.lo, RANK.gap);
  }
  if (right) {
    const next = after(right, ts, EPS);
    const gap = next ? next.lo - right.hi : 0;
    if (gap >= MIN_GAP) pick.offer(right.lo - gap - w - m.lo, RANK.gap);
  }
  return pick.best;
}

/** Guide lines where the chosen lines of `m` meet lines of the targets. */
function alignGuides(
  axis: Axis,
  m: Span,
  ts: readonly Span[],
  movingLines: readonly LineName[],
): Guide[] {
  const found = new Map<number, { pos: number; from: number; to: number; marks: Set<number> }>();
  const markOf = (s: Span, l: LineName, into: Set<number>) => {
    if (l === 'mid') into.add(pmid(s));
    else {
      into.add(s.plo);
      into.add(s.phi);
    }
  };
  for (const ml of movingLines) {
    const pos = lineAt(m, ml);
    for (const t of ts)
      for (const tl of LINES) {
        if (Math.abs(lineAt(t, tl) - pos) >= EPS) continue;
        const key = Math.round(pos * 100);
        let g = found.get(key);
        if (!g) {
          g = { pos, from: m.plo, to: m.phi, marks: new Set() };
          markOf(m, ml, g.marks);
          found.set(key, g);
        }
        g.from = Math.min(g.from, t.plo);
        g.to = Math.max(g.to, t.phi);
        markOf(t, tl, g.marks);
      }
  }
  return [...found.values()].map((g) => ({
    axis,
    pos: g.pos,
    from: g.from,
    to: g.to,
    marks: [...g.marks].sort((a, b) => a - b),
  }));
}

/** The gap between `a` and `b` (a before b), drawn across the middle of their overlap. */
const gapSegment = (a: Span, b: Span): GapSegment => ({
  from: a.hi,
  to: b.lo,
  at: (Math.max(a.plo, b.plo) + Math.min(a.phi, b.phi)) / 2,
});

const sameGap = (a: number, b: number) => Math.abs(a - b) < EPS;

/** Equal gaps around `m` (between two neighbours, or continuing a row). */
function spacingGuides(axis: Axis, m: Span, ts: readonly Span[]): Spacing[] {
  const left = before(m, ts, EPS);
  const right = after(m, ts, EPS);
  const gl = left ? m.lo - left.hi : -1;
  const gr = right ? right.lo - m.hi : -1;

  const walkBack = (gap: number): GapSegment[] => {
    const segs = [gapSegment(left!, m)];
    let cur = left!;
    for (let i = 0; i < MAX_CHAIN; i++) {
      const prev = before(cur, ts, EPS);
      if (!prev || !sameGap(cur.lo - prev.hi, gap)) break;
      segs.unshift(gapSegment(prev, cur));
      cur = prev;
    }
    return segs;
  };
  const walkOn = (gap: number): GapSegment[] => {
    const segs = [gapSegment(m, right!)];
    let cur = right!;
    for (let i = 0; i < MAX_CHAIN; i++) {
      const next = after(cur, ts, EPS);
      if (!next || !sameGap(next.lo - cur.hi, gap)) break;
      segs.push(gapSegment(cur, next));
      cur = next;
    }
    return segs;
  };

  if (left && right && gl >= MIN_GAP && sameGap(gl, gr))
    return [{ axis, gap: gl, segments: [...walkBack(gl), ...walkOn(gr)] }];
  const out: Spacing[] = [];
  if (left && gl >= MIN_GAP) {
    const segs = walkBack(gl);
    if (segs.length > 1) out.push({ axis, gap: gl, segments: segs });
  }
  if (right && gr >= MIN_GAP) {
    const segs = walkOn(gr);
    if (segs.length > 1) out.push({ axis, gap: gr, segments: segs });
  }
  return out;
}

const limitOf = (o: SnapOptions) => (o.threshold ?? SNAP_DISTANCE) / (o.scale ?? 1);
const shifted = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });

// --- Move ----------------------------------------------------------------------------

/**
 * Snap a moved box: `box` is where the pointer puts it, `targets` the boxes that
 * stay. Returns the correction to add to the move and what to draw.
 */
export function snapMove(box: Rect, targets: readonly Rect[], opts: SnapOptions = {}): MoveSnap {
  if (opts.enabled === false || targets.length === 0)
    return { dx: 0, dy: 0, rect: box, guides: NO_GUIDES };
  const limit = limitOf(opts);
  const tx = targets.map((t) => span(t, 'x'));
  const ty = targets.map((t) => span(t, 'y'));
  const dx = moveCandidate(span(box, 'x'), tx, limit)?.delta ?? 0;
  const dy = moveCandidate(span(box, 'y'), ty, limit)?.delta ?? 0;
  const rect = shifted(box, dx, dy);
  const mx = span(rect, 'x');
  const my = span(rect, 'y');
  return {
    dx,
    dy,
    rect,
    guides: {
      guides: [...alignGuides('x', mx, tx, LINES), ...alignGuides('y', my, ty, LINES)],
      spacings: [...spacingGuides('x', mx, tx), ...spacingGuides('y', my, ty)],
      sizes: [],
    },
  };
}

// --- Resize --------------------------------------------------------------------------

/** The side of the box that `handle` moves along `axis`, if any. */
function movingSide(handle: ResizeHandle, axis: Axis): 'lo' | 'hi' | null {
  const [lo, hi] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
  return handle.includes(lo!) ? 'lo' : handle.includes(hi!) ? 'hi' : null;
}

/** Best correction of the moving side along one axis (other boxes' lines, equal size). */
function resizeCandidate(
  s: Span,
  side: 'lo' | 'hi',
  ts: readonly Span[],
  limit: number,
): Candidate | null {
  const pick = picker(limit);
  const v = side === 'lo' ? s.lo : s.hi;
  for (const t of ts) {
    pick.offer(t.lo - v, RANK.edge);
    pick.offer(t.hi - v, RANK.edge);
    pick.offer(mid(t) - v, RANK.mixed);
    const grow = size(t) - size(s);
    pick.offer(side === 'hi' ? grow : -grow, RANK.size);
  }
  return pick.best;
}

/**
 * Snap a resize: `base` is the node before the gesture, (`dx`, `dy`) the handle
 * offset under the pointer. The moving sides snap to other boxes' lines and to
 * their width or height. With `keepAspect` only the closer of the two axes snaps
 * and the other follows the ratio.
 */
export function snapResize(
  base: Rect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  keepAspect: boolean,
  targets: readonly Rect[],
  opts: SnapOptions = {},
): ResizeSnap {
  const raw = resizeBounds(base, handle, dx, dy, keepAspect);
  if (opts.enabled === false || targets.length === 0)
    return { dx, dy, rect: raw, guides: NO_GUIDES };
  const limit = limitOf(opts);
  const axes: Axis[] = ['x', 'y'];
  const spans = { x: targets.map((t) => span(t, 'x')), y: targets.map((t) => span(t, 'y')) };
  // With a locked ratio a side handle also moves the two sides across it; they follow.
  const sides = {
    x: movingSide(handle, 'x'),
    y: movingSide(handle, 'y'),
  };
  const picked: Record<Axis, Candidate | null> = { x: null, y: null };
  for (const a of axes) {
    const side = sides[a];
    if (side) picked[a] = resizeCandidate(span(raw, a), side, spans[a], limit);
  }

  let ndx = dx;
  let ndy = dy;
  const edgeOffset = (a: Axis, delta: number) => {
    const b = span(base, a);
    const r = span(raw, a);
    return sides[a] === 'lo' ? r.lo + delta - b.lo : r.hi + delta - b.hi;
  };
  if (!keepAspect) {
    if (picked.x) ndx = edgeOffset('x', picked.x.delta);
    if (picked.y) ndy = edgeOffset('y', picked.y.delta);
  } else {
    const best =
      picked.x && picked.y
        ? Math.abs(picked.y.delta) < Math.abs(picked.x.delta) - 1e-9
          ? 'y'
          : 'x'
        : picked.x
          ? 'x'
          : picked.y
            ? 'y'
            : null;
    if (best) {
      const r = span(raw, best);
      const grow = sides[best] === 'hi' ? picked[best]!.delta : -picked[best]!.delta;
      const k = (size(r) + grow) / size(span(base, best));
      if (sides.x) ndx = (sides.x === 'hi' ? 1 : -1) * (base.width * k - base.width);
      if (sides.y) ndy = (sides.y === 'hi' ? 1 : -1) * (base.height * k - base.height);
    }
  }
  const rect = resizeBounds(base, handle, ndx, ndy, keepAspect);

  const guides: Guide[] = [];
  const sizes: SizeMatch[] = [];
  for (const a of axes) {
    const side = sides[a];
    if (!side) continue;
    const s = span(rect, a);
    guides.push(...alignGuides(a, s, spans[a], [side]));
    const same = targets.filter((_, i) => Math.abs(size(spans[a][i]!) - size(s)) < EPS);
    if (same.length > 0) sizes.push({ axis: a, size: size(s), rects: [rect, ...same] });
  }
  return { dx: ndx, dy: ndy, rect, guides: { guides, spacings: [], sizes } };
}

// --- Targets from a diagram ---------------------------------------------------------------

/** Boxes to snap to: nodes and free texts, except `exclude` (the moving elements). */
export function snapTargets(d: Diagram, exclude: Partial<ElementIds> = {}): Rect[] {
  const nodes = new Set(exclude.nodeIds ?? []);
  const texts = new Set(exclude.textIds ?? []);
  const out: Rect[] = [];
  for (const n of Object.values(d.nodes)) if (!nodes.has(n.id)) out.push(n.bounds);
  for (const t of Object.values(d.texts)) if (!texts.has(t.id)) out.push(freeTextBox(t));
  return out;
}

/** Bounding box of the moved nodes, free texts and free strokes (null if none). */
export function movingBox(d: Diagram, ids: Partial<ElementIds>): Rect | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (r: Rect) => {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.width);
    y1 = Math.max(y1, r.y + r.height);
  };
  for (const id of ids.nodeIds ?? []) {
    const n = d.nodes[id];
    if (n) add(n.bounds);
  }
  for (const id of ids.textIds ?? []) {
    const t = d.texts[id];
    if (t) add(freeTextBox(t));
  }
  for (const id of ids.strokeIds ?? []) {
    for (const p of d.freeStrokes[id]?.points ?? []) add({ x: p.x, y: p.y, width: 0, height: 0 });
  }
  return x0 === Infinity ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
