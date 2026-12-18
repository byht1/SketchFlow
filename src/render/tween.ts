/**
 * Pure interpolation between two diagrams, used to animate a layout. The target
 * diagram defines the structure (which elements exist); the source only gives
 * starting geometry.
 */
import { pointAtHalfLength, resample } from '../geometry/path.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import type { Diagram, DiagramEdge, DiagramNode, EdgeEnd } from '../model/types.ts';
import { edgePolyline } from './edgeGeometry.ts';

/** Layout transition length (ms). */
export const TWEEN_MS = 450;

/** Cubic ease-in-out: slow start, fast middle, slow end. Clamped to [0, 1]. */
export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

export const lerpNumber = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerpVec = (a: Vec, b: Vec, t: number): Vec => ({
  x: lerpNumber(a.x, b.x, t),
  y: lerpNumber(a.y, b.y, t),
});

export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerpNumber(a.x, b.x, t),
  y: lerpNumber(a.y, b.y, t),
  width: lerpNumber(a.width, b.width, t),
  height: lerpNumber(a.height, b.height, t),
});

/** Linear progress of a tween that started at `start`, clamped to [0, 1]. */
export const tweenProgress = (start: number, now: number, duration = TWEEN_MS): number =>
  duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - start) / duration));

/**
 * Waypoints at the start of an edge's transition, with as many points as the
 * target: the old waypoints if the counts match, else points spread evenly along
 * the old drawn route (so a straight edge bends smoothly into its new route).
 */
export function startWaypoints(from: Diagram, fromEdge: DiagramEdge, count: number): Vec[] {
  if (fromEdge.waypoints.length === count) return fromEdge.waypoints;
  return resample(edgePolyline(from, fromEdge), count);
}

const lerpEnd = (a: EdgeEnd, b: EdgeEnd, t: number): EdgeEnd =>
  a.point === b.point ? b : { ...b, point: lerpVec(a.point, b.point, t) };

/**
 * The diagram at eased progress `t` from `from` to `to`. Node bounds move by id;
 * edge waypoints morph (see `startWaypoints`); an edge whose target is straight
 * switches to it at once. New elements appear in their target place. `t >= 1`
 * returns `to` itself.
 */
export function tweenDiagram(from: Diagram, to: Diagram, t: number): Diagram {
  if (t >= 1) return to;
  const nodes: Record<string, DiagramNode> = {};
  for (const [id, n] of Object.entries(to.nodes)) {
    const f = from.nodes[id];
    nodes[id] = f ? { ...n, bounds: lerpRect(f.bounds, n.bounds, t) } : n;
  }
  const edges: Record<string, DiagramEdge> = {};
  for (const [id, e] of Object.entries(to.edges)) {
    const f = from.edges[id];
    if (!f) {
      edges[id] = e;
      continue;
    }
    const n = e.waypoints.length;
    const start = n > 0 ? startWaypoints(from, f, n) : [];
    const next: DiagramEdge = {
      ...e,
      source: lerpEnd(f.source, e.source, t),
      target: lerpEnd(f.target, e.target, t),
      waypoints: start.map((p, i) => lerpVec(p, e.waypoints[i]!, t)),
    };
    // A laid-out label glides from where it was drawn (its old position or midpoint).
    if (e.labelPos) {
      const from0 =
        f.labelPos && f.waypoints.length > 0
          ? f.labelPos
          : pointAtHalfLength(edgePolyline(from, f));
      next.labelPos = lerpVec(from0, e.labelPos, t);
    }
    edges[id] = next;
  }
  return { ...to, nodes, edges };
}

export interface Tween {
  from: Diagram;
  to: Diagram;
  /** Timestamp (ms, `performance.now()` timeline) when the tween started. */
  start: number;
}

/**
 * What to draw now. While a tween runs towards the current diagram, the eased
 * in-between frame; otherwise (no tween, finished, or the diagram changed since,
 * e.g. undo) the current diagram itself.
 */
export function animatedFrame(
  present: Diagram,
  tween: Tween | null,
  now: number,
  duration = TWEEN_MS,
): Diagram {
  if (!tween || tween.to !== present) return present;
  return tweenDiagram(
    tween.from,
    tween.to,
    easeInOutCubic(tweenProgress(tween.start, now, duration)),
  );
}
