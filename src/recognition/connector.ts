/**
 * Connector recognition: open strokes whose shaft is bent, curved or wobbly
 * (elbow "L", "Z", "U"/"⊔", arcs), with an optional arrowhead at either end.
 *
 * The straight-shaft recognizers in heuristic.ts measure the shaft against the
 * global start → tip direction, so a bent shaft fails them. Here the head is found
 * from the LOCAL direction of the shaft just before the tip, and the shaft is
 * judged by its turning, not by its straightness. Guards keep scribbles, zig-zags,
 * waves, spirals and loops out (see `shaftOk`).
 */
import type { Vec } from '../geometry/types.ts';
import {
  cross,
  distance,
  dot,
  normalize,
  pathLength,
  pointToSegmentDistance,
  segmentsIntersect,
  sub,
} from '../geometry/index.ts';
import type { Recognition } from './types.ts';

export type PathRecognition = Extract<Recognition, { kind: 'path' }>;

export const CONNECTOR_THRESHOLDS = {
  /** Shaft length and chord below which a stroke is not a connector, px. */
  minShaft: 40,
  minChord: 30,
  /** Windows (px of path, each side) for measuring the turn at a point. */
  cuspWindows: [6, 10, 16],
  /** Tip refinement: look this far (px) around a cusp for the most forward point. */
  cuspWindow: 8,
  /** ... and try the forward-most points within this many px of it as the tip. */
  tipSlackPx: 8,
  /** A turn at least this sharp (degrees) within the window is a cusp (tip, barb end, zig). */
  cuspDeg: 100,
  /** Local shaft direction before the tip: this fraction of the shaft, clamped to px. */
  localFraction: 0.25,
  localMinPx: 12,
  localMaxPx: 60,
  /** A turn above this (degrees, over ±8 px) ends the local window: a corner of the shaft. */
  localCornerDeg: 25,
  /** The barbs' own axis may replace the shaft direction if within this angle, degrees. */
  headAxisMaxDeg: 50,
  /** Head size (farthest head point from the tip): absolute cap and fraction of the shaft. */
  headMaxPx: 140,
  headMaxFraction: 0.45,
  /** How far (px, or fraction of the head size) a head point may lie beyond the tip. */
  pastTipPx: 6,
  pastTipFraction: 0.3,
  /** Weighted mean cosine of head points against the backward direction. */
  headMinAlong: 0.35,
  /** Each barb's sideways reach, as a fraction of the head size, for a two-barb head. */
  barbMinLateral: 0.12,
  /** A one-barb head: stricter direction, a clear sideways reach and a minimum size. */
  oneBarbMinAlong: 0.55,
  oneBarbMinLateral: 0.15,
  oneBarbMinPx: 10,
  /** Douglas-Peucker tolerance for the shaft outline: fraction of length, clamped to px. */
  simplifyFraction: 0.025,
  simplifyMinPx: 3,
  simplifyMaxPx: 20,
  /** Max total absolute turning of the shaft, degrees (a "U" with overshoot is ~220°). */
  maxTurningDeg: 250,
  /** Max single corner of the simplified shaft, degrees (sharper = zig-zag / reversal). */
  maxCornerDeg: 140,
  /** Turns of one sign that add up to less than this (degrees) are wobble, not a bend. */
  bendMinDeg: 30,
  /** Max bends of alternating sign ("L"/"U" = 1, "Z"/"S" = 2). */
  maxBends: 2,
  /** Max shaft length / chord (deep narrow "U" ≈ 3). */
  maxDetour: 5,
  /** A hook at a shaft end shorter than this (px) is a pen-lift artifact and is trimmed. */
  hookPx: 10,
} as const;

const T = CONNECTOR_THRESHOLDS;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toDeg = (rad: number) => (rad * 180) / Math.PI;

function cumulative(f: readonly Vec[]): number[] {
  const s = [0];
  for (let i = 1; i < f.length; i++) s.push(s[i - 1]! + distance(f[i - 1]!, f[i]!));
  return s;
}

/** Index of the first point at arc length ≥ `target` (clamped to the path). */
function indexAt(s: readonly number[], target: number): number {
  if (target <= 0) return 0;
  let lo = 0;
  let hi = s.length - 1;
  if (target >= s[hi]!) return hi;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Unsigned turn (degrees) at point i, measured over `w` px of path on each side. */
function turnOver(f: readonly Vec[], s: readonly number[], i: number, w: number): number {
  const a = f[indexAt(s, s[i]! - w)]!;
  const b = f[indexAt(s, s[i]! + w)]!;
  const p = f[i]!;
  if (distance(a, p) < 1e-6 || distance(p, b) < 1e-6) return 0;
  const u = normalize(sub(p, a));
  const v = normalize(sub(b, p));
  return toDeg(Math.acos(Math.max(-1, Math.min(1, dot(u, v)))));
}

/**
 * Turn at point i: the sharpest over a few window sizes, so a tip that the hand
 * rounded over several px still reads as sharp, and a tiny head is not skipped.
 */
function turnAt(f: readonly Vec[], s: readonly number[], i: number): number {
  let best = 0;
  for (const w of T.cuspWindows) best = Math.max(best, turnOver(f, s, i, w));
  return best;
}

interface CuspRun {
  /** First and last index of a run of sharp points, and its sharpest point. */
  start: number;
  end: number;
  sharpest: number;
}

/**
 * Runs of sharp points (turn ≥ `cuspDeg`) with arc length in [from, to]. A small
 * head can merge the tip and the barb ends into one run.
 */
function cusps(f: readonly Vec[], s: readonly number[], from: number, to: number): CuspRun[] {
  const out: CuspRun[] = [];
  let i = indexAt(s, from);
  const end = indexAt(s, to);
  while (i <= end) {
    if (turnAt(f, s, i) < T.cuspDeg) {
      i++;
      continue;
    }
    const start = i;
    let sharpest = i;
    let bestTurn = -1;
    while (i <= end && turnAt(f, s, i) >= T.cuspDeg) {
      const t = turnAt(f, s, i);
      if (t > bestTurn) {
        bestTurn = t;
        sharpest = i;
      }
      i++;
    }
    out.push({ start, end: i - 1, sharpest });
  }
  return out;
}

export interface HeadFit {
  /** Index of the tip in the path. */
  tip: number;
  barbs: 1 | 2;
  /** 0..1, how clean the head is. */
  quality: number;
}

/**
 * Judge the part of `f` after index `tip` as an arrowhead whose shaft arrives along
 * `dir`. Every head point must lie behind the tip; the head points back along the
 * shaft (mean cosine) and reaches out to both sides (two barbs) or clearly to one.
 */
function judgeHeadAlong(
  f: readonly Vec[],
  tip: number,
  dir: Vec,
  shaftLen: number,
): HeadFit | null {
  const head = f.slice(tip);
  const t = f[tip]!;
  if (pathLength(head) < 10) return null;
  let ext = 0;
  for (const p of head) ext = Math.max(ext, distance(p, t));
  const maxExt = Math.min(T.headMaxPx, T.headMaxFraction * shaftLen);
  if (ext < 8 || ext > maxExt) return null;
  // A long, busy tail is a scribble, not a head.
  if (pathLength(head) > 6 * ext) return null;
  const backward = { x: -dir.x, y: -dir.y };
  let alongSum = 0;
  let weight = 0;
  let left = 0;
  let right = 0;
  for (const p of head) {
    const rel = sub(p, t);
    const r = Math.hypot(rel.x, rel.y);
    // Runs on past the tip (returning to it may overshoot a little).
    if (dot(rel, dir) > Math.max(T.pastTipPx, T.pastTipFraction * ext)) return null;
    if (r < 0.35 * ext) continue;
    alongSum += dot(rel, backward);
    weight += r;
    const side = cross(dir, rel);
    if (side > 0) left = Math.max(left, side);
    else right = Math.max(right, -side);
  }
  if (weight === 0) return null;
  const along = alongSum / weight;
  const lateralMin = Math.min(left, right);
  const lateralMax = Math.max(left, right);
  if (along >= T.headMinAlong && lateralMin >= Math.max(2, T.barbMinLateral * ext)) {
    const quality =
      (clamp01((along - T.headMinAlong) / 0.4) +
        clamp01((lateralMin / ext - T.barbMinLateral) / 0.3)) /
      2;
    return { tip, barbs: 2, quality };
  }
  if (
    along >= T.oneBarbMinAlong &&
    ext >= T.oneBarbMinPx &&
    lateralMax >= T.oneBarbMinLateral * ext
  ) {
    return { tip, barbs: 1, quality: 0.5 * clamp01((along - T.oneBarbMinAlong) / 0.3) };
  }
  return null;
}

/**
 * `judgeHeadAlong` with the shaft's local direction; if that fails, with the axis
 * of the head itself (the bisector of its two farthest points on either side),
 * when that axis is close to the shaft direction: a shaft that still curves at
 * the tip arrives at a slant to the head.
 */
function judgeHead(f: readonly Vec[], tip: number, dir: Vec, shaftLen: number): HeadFit | null {
  const fit = judgeHeadAlong(f, tip, dir, shaftLen);
  if (fit) return fit;
  const t = f[tip]!;
  let p1: Vec | null = null;
  let r1 = 0;
  for (const p of f.slice(tip)) {
    const r = distance(p, t);
    if (r > r1) {
      r1 = r;
      p1 = p;
    }
  }
  if (!p1 || r1 < 8) return null;
  const u1 = normalize(sub(p1, t));
  // The farthest point on the other side of the shaft line (the other barb).
  let p2: Vec | null = null;
  let r2 = 0;
  const side1 = Math.sign(cross(dir, u1));
  for (const p of f.slice(tip)) {
    const rel = sub(p, t);
    const r = Math.hypot(rel.x, rel.y);
    if (r >= 0.3 * r1 && Math.sign(cross(dir, rel)) !== side1 && r > r2) {
      r2 = r;
      p2 = p;
    }
  }
  if (!p2) return null;
  const u2 = normalize(sub(p2, t));
  const axis = normalize({ x: -(u1.x + u2.x), y: -(u1.y + u2.y) });
  if (dot(axis, dir) < Math.cos((T.headAxisMaxDeg * Math.PI) / 180)) return null;
  return judgeHeadAlong(f, tip, axis, shaftLen);
}

/**
 * Direction of the shaft arriving at index `i`: over its last ~25% (12–60 px), but
 * not across a bend: the window stops at the last corner before the tip, so a
 * shaft that bends just before the head still gives the head's own axis.
 */
function localDir(f: readonly Vec[], s: readonly number[], i: number): Vec | null {
  const p = f[i]!;
  const maxBack = Math.min(T.localMaxPx, Math.max(T.localMinPx, T.localFraction * s[i]!));
  let back = maxBack;
  // Start past the tip's own rounding; stop at the first corner.
  for (let d = 2 * T.cuspWindow; d < maxBack; d += 2) {
    const j = indexAt(s, s[i]! - d);
    if (j === 0) break;
    if (turnOver(f, s, j, T.cuspWindow) > T.localCornerDeg) {
      back = Math.max(T.localMinPx, d);
      break;
    }
  }
  const q = f[indexAt(s, s[i]! - back)]!;
  return distance(q, p) < 4 ? null : normalize(sub(p, q));
}

/**
 * An arrowhead at the END of `f` (reverse the path to look at the start). The tip is
 * the first cusp near the end after which the rest of the stroke is a valid head;
 * the head is judged against the shaft's local direction just before the tip, so
 * the shaft may bend anywhere before it. Handles out-and-back heads ("tip, barb,
 * tip, barb"), triangle heads and uneven barbs.
 */
export function findHeadAtEnd(f: readonly Vec[]): HeadFit | null {
  if (f.length < 4) return null;
  const s = cumulative(f);
  const L = s[s.length - 1]!;
  const searchFrom = Math.max(T.minShaft * 0.75, L - 4 * T.headMaxPx, 0.4 * L);
  for (const run of cusps(f, s, searchFrom, L - 6)) {
    // The tip is the point of the run (± a little) farthest along the arriving shaft.
    const lo = indexAt(s, s[run.start]! - T.cuspWindow);
    const hi = indexAt(s, s[run.end]! + T.cuspWindow);
    const dir0 = localDir(f, s, lo);
    if (!dir0) continue;
    // Tip candidates: the forward-most points of the run (local maxima along the
    // arriving shaft, within `tipSlackPx` of the farthest), earliest first. The hand
    // often returns to the tip a little beyond the first visit, or not quite to it.
    let best = -Infinity;
    for (let i = lo; i <= hi; i++) best = Math.max(best, dot(f[i]!, dir0));
    for (let tip = lo; tip <= hi; tip++) {
      const proj = dot(f[tip]!, dir0);
      if (proj < best - T.tipSlackPx) continue;
      if (tip > lo && dot(f[tip - 1]!, dir0) > proj) continue;
      if (tip < hi && dot(f[tip + 1]!, dir0) > proj) continue;
      const dir = localDir(f, s, tip);
      if (!dir) continue;
      const fit = judgeHead(f, tip, dir, s[tip]!);
      if (fit) return fit;
    }
  }
  return null;
}

/** Douglas-Peucker simplification. */
export function simplify(points: readonly Vec[], eps: number): Vec[] {
  if (points.length <= 2) return points.map((p) => ({ ...p }));
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    let idx = -1;
    let maxD = eps;
    for (let i = a + 1; i < b; i++) {
      const d = pointToSegmentDistance(points[i]!, points[a]!, points[b]!);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0) {
      keep[idx] = true;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]).map((p) => ({ ...p }));
}

/** Drop a short pen-lift hook (a cusp within the last `hookPx`) at the end of `f`. */
function trimHook(f: Vec[]): Vec[] {
  const s = cumulative(f);
  const L = s[s.length - 1]!;
  const found = cusps(f, s, L - T.hookPx, L - 1);
  return found.length > 0 ? f.slice(0, found[0]!.sharpest + 1) : f;
}

export interface ShaftShape {
  /** Total absolute turning, degrees. */
  turning: number;
  /** Sharpest single corner of the simplified shaft, degrees. */
  maxCorner: number;
  /** Bends: runs of same-sign turning that add up to at least `bendMinDeg`. */
  bends: number;
  selfIntersections: number;
  /** Shaft length / chord. */
  detour: number;
  simplified: Vec[];
}

export function shaftShape(shaft: readonly Vec[]): ShaftShape {
  const len = pathLength(shaft);
  const chord = distance(shaft[0]!, shaft[shaft.length - 1]!);
  const eps = Math.min(T.simplifyMaxPx, Math.max(T.simplifyMinPx, T.simplifyFraction * len));
  const simple = simplify(shaft, eps);
  let turning = 0;
  let maxCorner = 0;
  const runs: number[] = []; // signed sums of consecutive same-sign turns
  for (let i = 1; i < simple.length - 1; i++) {
    const u = sub(simple[i]!, simple[i - 1]!);
    const v = sub(simple[i + 1]!, simple[i]!);
    const a = toDeg(Math.atan2(cross(u, v), dot(u, v)));
    turning += Math.abs(a);
    maxCorner = Math.max(maxCorner, Math.abs(a));
    const last = runs[runs.length - 1];
    if (last !== undefined && Math.sign(last) === Math.sign(a)) runs[runs.length - 1] = last + a;
    else runs.push(a);
  }
  // Ignore wobble-sized runs, then merge neighbours that now share a sign.
  const big = runs.filter((r) => Math.abs(r) >= T.bendMinDeg);
  let bends = 0;
  for (let i = 0; i < big.length; i++) {
    if (i === 0 || Math.sign(big[i]!) !== Math.sign(big[i - 1]!)) bends++;
  }
  let selfIntersections = 0;
  for (let i = 0; i < simple.length - 1; i++) {
    for (let j = i + 2; j < simple.length - 1; j++) {
      if (segmentsIntersect(simple[i]!, simple[i + 1]!, simple[j]!, simple[j + 1]!))
        selfIntersections++;
    }
  }
  return {
    turning,
    maxCorner,
    bends,
    selfIntersections,
    detour: len / Math.max(1e-9, chord),
    simplified: simple,
  };
}

/** The false-positive guards: is this shaft a plausible connector? */
export function shaftOk(shape: ShaftShape): boolean {
  return (
    shape.turning <= T.maxTurningDeg &&
    shape.maxCorner <= T.maxCornerDeg &&
    shape.bends <= T.maxBends &&
    shape.selfIntersections === 0 &&
    shape.detour <= T.maxDetour
  );
}

/**
 * An open stroke as a connector candidate, or null. `f` is the stroke resampled
 * finely (~2 px). A head may be at either end; the result always has it at `to`.
 */
export function connectorFrom(f: readonly Vec[]): PathRecognition | null {
  const atEnd = findHeadAtEnd(f);
  const reversed = [...f].reverse();
  const atStart = findHeadAtEnd(reversed);
  let path: Vec[];
  let head: HeadFit | null = null;
  // Prefer a full head; on a tie the end (heads are usually drawn last).
  if (atEnd && (!atStart || atEnd.barbs >= atStart.barbs)) {
    head = atEnd;
    path = f.slice(0, atEnd.tip + 1);
  } else if (atStart) {
    head = atStart;
    path = reversed.slice(0, atStart.tip + 1);
  } else {
    path = [...f];
  }
  // Trim pen-lift hooks at the free ends (not at the tip).
  if (!head) path = trimHook(path);
  path = trimHook([...path].reverse()).reverse();
  if (path.length < 2) return null;

  const shaftLen = pathLength(path);
  const from = path[0]!;
  const to = path[path.length - 1]!;
  const chord = distance(from, to);
  if (shaftLen < T.minShaft || chord < T.minChord) return null;
  const shape = shaftShape(path);
  if (!shaftOk(shape)) return null;

  const q =
    (clamp01((T.maxTurningDeg - shape.turning) / T.maxTurningDeg) +
      clamp01((T.maxCornerDeg - shape.maxCorner) / T.maxCornerDeg) +
      (head ? head.quality : 0.5)) /
    3;
  return {
    kind: 'path',
    from: { ...from },
    to: { ...to },
    barbs: head ? head.barbs : 0,
    straightness: chord / shaftLen,
    points: shape.simplified,
    confidence: 0.62 + 0.3 * q,
  };
}
