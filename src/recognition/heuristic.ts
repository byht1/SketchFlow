import type { Rect, Vec } from '../geometry/types.ts';
import {
  boundingBox,
  cross,
  distance,
  distanceToPolyline,
  dot,
  normalize,
  pathLength,
  pointToSegmentDistance,
  rectCenter,
  resample,
  rotateAround,
  sub,
} from '../geometry/index.ts';
import type { Stroke } from '../input/types.ts';
import { connectorFrom } from './connector.ts';
import { MIN_CONFIDENCE } from './types.ts';
import type { Recognition, Recognizer, RecognizedShapeKind } from './types.ts';

/**
 * Thresholds of the heuristic recognizer. Sizes are in CSS px; ratios are unitless.
 * Tuned on `tests/fixtures/strokes/*.json` (see `npm test`).
 */
export const THRESHOLDS = {
  /** Strokes whose bounding box is smaller than this are noise / dots. */
  tinySize: 8,
  /** Closed if the end comes back within this fraction of the mean side length. */
  closeGap: 0.3,
  /** A closed outline must be at least this long relative to the mean side. */
  closedMinPathRatio: 2.4,
  /** Shorter side / longer side; thinner closed strokes are not shapes. */
  closedMinAspect: 0.08,
  /** Rotation search for closed shapes, degrees (±) and step. */
  maxRotationDeg: 12,
  rotationStepDeg: 3,
  /** Normalized fit error at which a shape still gets full fit score, and where it drops to zero. */
  shapeErrGood: 0.03,
  shapeErrBad: 0.09,
  /** Straightness (chord / path length) for lines and arrow shafts. */
  lineStraightness: 0.88,
  shaftStraightness: 0.9,
  /** Max size (longest arm) of a lone arrowhead. */
  arrowheadMaxArm: 120,
  /** Opening angle range of a lone arrowhead, degrees. */
  arrowheadMinAngle: 20,
  arrowheadMaxAngle: 125,
} as const;

const FIT_SAMPLES = 64;
/** The pen has turned back once it retreats this far (px) along the shaft. */
const TURN_BACK_PX = 4;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

type ShapeRecognition = Extract<Recognition, { kind: 'shape' }>;

export interface ShapeFit {
  shape: RecognizedShapeKind;
  /** Mean symmetric distance between stroke and outline, divided by the mean side. */
  error: number;
  bounds: Rect;
  rotationDeg: number;
}

/**
 * Path length that ignores sampling jitter: measured on a copy resampled to ~6 px steps,
 * so 1 px pointer noise between dense samples does not inflate it.
 */
function robustLength(points: readonly Vec[]): number {
  const raw = pathLength(points);
  return pathLength(resample(points, Math.max(2, Math.round(raw / 6) + 1)));
}

function dedupe(points: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push({ x: p.x, y: p.y });
  }
  return out;
}

// ---------- closed shapes ----------

function outline(shape: RecognizedShapeKind, r: Rect): Vec[] {
  const { x, y, width: w, height: h } = r;
  if (shape === 'rectangle') {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  if (shape === 'diamond') {
    return [
      { x: x + w / 2, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y + h },
      { x, y: y + h / 2 },
    ];
  }
  const c = rectCenter(r);
  return Array.from({ length: 48 }, (_, k) => {
    const a = (k / 48) * 2 * Math.PI;
    return { x: c.x + (w / 2) * Math.cos(a), y: c.y + (h / 2) * Math.sin(a) };
  });
}

function symmetricError(points: Vec[], poly: Vec[], scale: number): number {
  let a = 0;
  for (const p of points) a += distanceToPolyline(p, poly, true);
  const samples = resample([...poly, poly[0]!], FIT_SAMPLES);
  let b = 0;
  for (const s of samples) b += distanceToPolyline(s, points, false);
  return (a / points.length + b / samples.length) / 2 / scale;
}

/** Fit rectangle, ellipse and diamond (allowing a small rotation); sorted best first. */
export function fitClosedShapes(points: readonly Vec[]): ShapeFit[] {
  const pts = resample(points, FIT_SAMPLES);
  const center = rectCenter(boundingBox(pts));
  const best = new Map<RecognizedShapeKind, ShapeFit>();
  const { maxRotationDeg, rotationStepDeg } = THRESHOLDS;
  for (let deg = -maxRotationDeg; deg <= maxRotationDeg; deg += rotationStepDeg) {
    const rad = (deg * Math.PI) / 180;
    const q = deg === 0 ? pts : pts.map((p) => rotateAround(p, center, -rad));
    const bb = boundingBox(q);
    const scale = Math.max(1, (bb.width + bb.height) / 2);
    for (const shape of ['rectangle', 'ellipse', 'diamond'] as const) {
      const error = symmetricError(q, outline(shape, bb), scale);
      const prev = best.get(shape);
      if (!prev || error < prev.error) {
        // Output axis-aligned bounds around the de-rotated center.
        const c = rotateAround(rectCenter(bb), center, rad);
        best.set(shape, {
          shape,
          error,
          rotationDeg: deg,
          bounds: {
            x: c.x - bb.width / 2,
            y: c.y - bb.height / 2,
            width: bb.width,
            height: bb.height,
          },
        });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.error - b.error);
}

function closedness(points: Vec[], bb: Rect, length: number): boolean {
  const meanSide = (bb.width + bb.height) / 2;
  const minSide = Math.min(bb.width, bb.height);
  const maxSide = Math.max(bb.width, bb.height);
  if (minSide < THRESHOLDS.tinySize || minSide / maxSide < THRESHOLDS.closedMinAspect) return false;
  if (length < THRESHOLDS.closedMinPathRatio * meanSide) return false;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const quarter = Math.max(2, Math.floor(points.length / 4));
  // Overshoot: the end runs past the start along the first edge, so compare the end
  // with the whole early part of the stroke (and the start with the late part).
  const early = points.slice(0, quarter);
  const late = points.slice(points.length - quarter);
  const gap = Math.min(
    distance(first, last),
    distanceToPolyline(last, early, false),
    distanceToPolyline(first, late, false),
  );
  return gap <= THRESHOLDS.closeGap * meanSide;
}

function recognizeClosed(points: Vec[]): ShapeRecognition | null {
  const fits = fitClosedShapes(points);
  const best = fits[0]!;
  const second = fits[1]!;
  const { shapeErrGood, shapeErrBad } = THRESHOLDS;
  const fit = clamp01((shapeErrBad - best.error) / (shapeErrBad - shapeErrGood));
  // How clearly the best shape beats the runner-up (0 = tie, 1 = second is twice as bad).
  const margin = clamp01((second.error - best.error) / Math.max(1e-9, best.error));
  const confidence = clamp01(0.35 + 0.4 * fit + 0.25 * margin) * (fit > 0 ? 1 : 0.5);
  return { kind: 'shape', shape: best.shape, bounds: best.bounds, confidence };
}

// ---------- open strokes ----------

type ArrowRecognition = Extract<Recognition, { kind: 'arrow' }>;

/**
 * One-stroke arrow: a straight shaft from the start to the tip (the point farthest
 * from the start), then a short head that goes back from the tip on both sides.
 */
function arrowFrom(f: Vec[]): ArrowRecognition | null {
  const start = f[0]!;
  let maxD = 0;
  for (const p of f) maxD = Math.max(maxD, distance(p, start));
  if (maxD < 20) return null;
  // Walk the shaft direction until the stroke turns back: that turn is the tip.
  // (The head returns to the tip, so the farthest point alone is ambiguous.)
  const nearEnd = f.findIndex((p) => distance(p, start) >= maxD - Math.max(4, 0.05 * maxD));
  const axis = normalize(sub(f[nearEnd]!, start));
  let tipIdx = nearEnd;
  let best = -Infinity;
  for (let i = nearEnd; i < f.length; i++) {
    const proj = dot(sub(f[i]!, start), axis);
    if (proj > best) {
      best = proj;
      tipIdx = i;
    } else if (proj < best - TURN_BACK_PX) break;
  }
  const tip = f[tipIdx]!;
  const shaft = f.slice(0, tipIdx + 1);
  const shaftLen = distance(start, tip);
  const straight = shaftLen / Math.max(1e-9, robustLength(shaft));
  if (straight < THRESHOLDS.shaftStraightness) return null;

  const head = f.slice(tipIdx);
  const headPath = pathLength(head);
  let headExt = 0;
  for (const p of head) headExt = Math.max(headExt, distance(p, tip));
  if (headPath < Math.max(10, 0.06 * shaftLen)) return null;
  if (headExt < Math.max(8, 0.025 * shaftLen) || headExt > 0.6 * shaftLen) return null;

  const dir = normalize(sub(tip, start));
  const backward = { x: -dir.x, y: -dir.y };
  // Mean cosine between head points and the backward direction, weighted by distance from the tip.
  let alongSum = 0;
  let weight = 0;
  let left = 0;
  let right = 0;
  for (const p of head) {
    const rel = sub(p, tip);
    const r = Math.hypot(rel.x, rel.y);
    if (r < 0.35 * headExt) continue;
    alongSum += dot(rel, backward);
    weight += r;
    const side = cross(dir, rel);
    if (side > 0) left = Math.max(left, side);
    else right = Math.max(right, -side);
  }
  if (weight === 0) return null;
  const along = alongSum / weight;
  const lateral = Math.min(left, right);
  if (along < 0.35 || lateral < Math.max(2, 0.15 * headExt)) return null;

  const q =
    (clamp01((straight - THRESHOLDS.shaftStraightness) / 0.08) +
      clamp01((along - 0.35) / 0.4) +
      clamp01((lateral / headExt - 0.15) / 0.3)) /
    3;
  return { kind: 'arrow', from: start, to: tip, confidence: 0.62 + 0.38 * q };
}

/** Angle at `vertex` between the rays to `a` and `b`, degrees. */
function angleAt(vertex: Vec, a: Vec, b: Vec): number {
  const u = normalize(sub(a, vertex));
  const v = normalize(sub(b, vertex));
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI;
}

/** First point of `path` at least `dist` (straight-line) away from its start. */
function pointAlong(path: Vec[], dist: number): Vec {
  const origin = path[0]!;
  return path.find((p) => distance(p, origin) >= dist) ?? path[path.length - 1]!;
}

type ArrowheadRecognition = Extract<Recognition, { kind: 'arrowhead' }>;

/** A lone "V" or ">": two straight arms of similar length meeting at a sharp vertex. */
function arrowheadFrom(f: Vec[]): ArrowheadRecognition | null {
  const a = f[0]!;
  const b = f[f.length - 1]!;
  let vertex = 0;
  let maxDev = -1;
  for (let i = 1; i < f.length - 1; i++) {
    const d = pointToSegmentDistance(f[i]!, a, b);
    if (d > maxDev) {
      maxDev = d;
      vertex = i;
    }
  }
  if (vertex === 0) return null;
  const tip = f[vertex]!;
  const l1 = distance(a, tip);
  const l2 = distance(tip, b);
  const longArm = Math.max(l1, l2);
  const shortArm = Math.min(l1, l2);
  if (shortArm < 7 || longArm > THRESHOLDS.arrowheadMaxArm || longArm / shortArm > 2.5) return null;
  const s1 = l1 / Math.max(1e-9, robustLength(f.slice(0, vertex + 1)));
  const s2 = l2 / Math.max(1e-9, robustLength(f.slice(vertex)));
  if (s1 < 0.9 || s2 < 0.9) return null;
  const opening = angleAt(tip, a, b);
  // The vertex must be sharp, not a smooth arc: measure the opening close to the vertex too.
  const nearA = pointAlong(f.slice(0, vertex + 1).reverse(), 0.5 * l1);
  const nearB = pointAlong(f.slice(vertex), 0.5 * l2);
  const openingNear = angleAt(tip, nearA, nearB);
  const { arrowheadMinAngle: minA, arrowheadMaxAngle: maxA } = THRESHOLDS;
  if (opening < minA || opening > maxA || openingNear > maxA) return null;
  const q =
    (clamp01((Math.min(s1, s2) - 0.9) / 0.07) +
      clamp01((2.5 - longArm / shortArm) / 1.2) +
      clamp01(1 - Math.abs(opening - 65) / 60)) /
    3;
  return { kind: 'arrowhead', tip, confidence: 0.62 + 0.38 * q };
}

type LineRecognition = Extract<Recognition, { kind: 'line' }>;

function lineFrom(f: Vec[]): LineRecognition | null {
  const a = f[0]!;
  const b = f[f.length - 1]!;
  const chord = distance(a, b);
  if (chord < 10) return null;
  const straight = chord / Math.max(1e-9, robustLength(f));
  let maxDev = 0;
  for (const p of f) maxDev = Math.max(maxDev, pointToSegmentDistance(p, a, b));
  const dev = maxDev / chord;
  const q = Math.min(
    clamp01((straight - THRESHOLDS.lineStraightness) / 0.08),
    clamp01((0.12 - dev) / 0.09),
  );
  if (q <= 0) return null;
  return { kind: 'line', from: a, to: b, confidence: 0.5 + 0.5 * q };
}

// ---------- recognizer ----------

export class HeuristicRecognizer implements Recognizer {
  recognize(stroke: Stroke): Recognition {
    const points = dedupe(stroke.points);
    if (points.length < 2) return { kind: 'unknown', confidence: 1 };
    const bb = boundingBox(points);
    if (Math.max(bb.width, bb.height) < THRESHOLDS.tinySize)
      return { kind: 'unknown', confidence: 1 };

    const length = pathLength(points);
    const fine = resample(points, Math.min(400, Math.max(40, Math.round(length / 2))));
    const candidates: Recognition[] = [];

    if (closedness(fine, bb, length)) {
      const shape = recognizeClosed(points);
      if (shape) candidates.push(shape);
    } else {
      const forward = arrowFrom(fine);
      const backward = arrowFrom([...fine].reverse());
      for (const c of [forward, backward, arrowheadFrom(fine), lineFrom(fine)]) {
        if (c) candidates.push(c);
      }
      // Bent / curved connectors only when no straight reading is confident.
      if (!candidates.some((c) => c.confidence >= MIN_CONFIDENCE)) {
        const path = connectorFrom(fine);
        if (path) candidates.push(path);
      }
    }

    candidates.sort((x, y) => y.confidence - x.confidence);
    const best = candidates[0];
    if (!best) return { kind: 'unknown', confidence: 0.9 };
    return best;
  }
}
