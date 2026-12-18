/**
 * Pure pointer-gesture decisions for the pencil (other tools: toolGestures.ts).
 * A pencil press is disambiguated by where it starts:
 *
 * - Press inside the inner CORE_RATIO (60%) "core" of a node → the node is grabbed:
 *   moving more than DRAG_THRESHOLD px drags it (with the selection, if the node is
 *   selected); releasing without moving is a click (select).
 * - Press anywhere else — the outline band of a node, near a node, empty canvas →
 *   the pencil draws. So arrows start at a shape's edge. A stroke that never moves
 *   more than DRAG_THRESHOLD px is a click instead (select / clear selection).
 * - Exception: within the two-stroke-arrow window, a press near the end of the line
 *   just drawn always draws, so the "V" head can be drawn inside a shape.
 *
 * The rule is the same for mouse, touch and pen and needs no timing.
 */
import { distance } from '../geometry/vec.ts';
import { distanceToPolyline } from '../geometry/path.ts';
import type { Vec } from '../geometry/types.ts';
import { emptySelection } from '../model/selection.ts';
import type { ElementIds, ElementRef } from '../model/selection.ts';
import { freeTextBox } from '../model/freeText.ts';
import { containsPoint, distanceToOutline } from '../model/shapeGeometry.ts';
import type { Diagram, DiagramNode } from '../model/types.ts';
import { COMBINE_DISTANCE, COMBINE_WINDOW_MS } from '../recognition/combine.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import type { CommitState } from './commitStroke.ts';

/** Movement (px) that separates a click from a drag or a stroke. */
export const DRAG_THRESHOLD = 4;
/** Share of a node (scaled around its center) that grabs the node instead of drawing. */
export const CORE_RATIO = 0.6;
/** Click tolerance (px) around outlines, edges and free strokes. */
export const HIT_TOLERANCE = 8;

/** What a pencil press starts (a subset of the tools' PressTarget). */
export type PencilPress = { kind: 'drag'; nodeId: string } | { kind: 'draw' };

/** Nodes from top to bottom (render order is insertion order, last on top). */
const nodesTopFirst = (d: Diagram): DiagramNode[] => Object.values(d.nodes).reverse();

/**
 * Decide what a primary press at `p` starts. `drawNear` are points (pending
 * two-stroke-arrow line ends) around which the press always draws.
 */
export function classifyPress(d: Diagram, p: Vec, drawNear: readonly Vec[] = []): PencilPress {
  if (drawNear.some((q) => distance(p, q) <= COMBINE_DISTANCE)) return { kind: 'draw' };
  const node = nodesTopFirst(d).find((n) => containsPoint(n, p, CORE_RATIO));
  return node ? { kind: 'drag', nodeId: node.id } : { kind: 'draw' };
}

/** Ends of the last line while an arrowhead may still be added to it (`now` in stroke time). */
export function pendingArrowEnds(state: CommitState, now: number): Vec[] {
  const line = state.lastLine;
  if (!line) return [];
  const elapsed = now - line.time;
  return elapsed >= 0 && elapsed <= COMBINE_WINDOW_MS ? [line.from, line.to] : [];
}

export const exceedsDragThreshold = (start: Vec, p: Vec): boolean =>
  distance(start, p) > DRAG_THRESHOLD;

/** A stroke whose points all stay within DRAG_THRESHOLD of its start is a click. */
export function isClickStroke(points: readonly Vec[]): boolean {
  const first = points[0];
  return !first || points.every((p) => !exceedsDragThreshold(first, p));
}

/** Topmost element at `p`: free texts (render on top), nodes, edges, then free strokes. */
export function hitTest(d: Diagram, p: Vec, tolerance = HIT_TOLERANCE): ElementRef | null {
  const text = Object.values(d.texts)
    .reverse()
    .find((t) => {
      const b = freeTextBox(t);
      return (
        p.x >= b.x - tolerance &&
        p.x <= b.x + b.width + tolerance &&
        p.y >= b.y - tolerance &&
        p.y <= b.y + b.height + tolerance
      );
    });
  if (text) return { type: 'text', id: text.id };
  const node = nodesTopFirst(d).find(
    (n) => containsPoint(n, p) || distanceToOutline(n, p) <= tolerance,
  );
  if (node) return { type: 'node', id: node.id };
  const edge = Object.values(d.edges)
    .reverse()
    .find((e) => distanceToPolyline(p, edgePolyline(d, e), false) <= tolerance);
  if (edge) return { type: 'edge', id: edge.id };
  const stroke = Object.values(d.freeStrokes)
    .reverse()
    .find((s) => distanceToPolyline(p, s.points, false) <= tolerance);
  return stroke ? { type: 'free', id: stroke.id } : null;
}

/** What a drag that grabbed `nodeId` moves: the selection if it holds the node, else the node. */
export function dragTargets(selection: ElementIds, nodeId: string): ElementIds {
  return selection.nodeIds.includes(nodeId) ? selection : { ...emptySelection, nodeIds: [nodeId] };
}

/** Max time (ms) between two taps of a double-tap (touch and pen). */
export const DOUBLE_TAP_MS = 400;
/** Max distance (px) between two taps of a double-tap. */
export const DOUBLE_TAP_DISTANCE = 16;

export interface Tap {
  p: Vec;
  time: number;
}

/** True if `cur` completes a double-tap started by `prev`. */
export const isDoubleTap = (prev: Tap | null, cur: Tap): boolean =>
  prev !== null &&
  cur.time >= prev.time &&
  cur.time - prev.time <= DOUBLE_TAP_MS &&
  distance(prev.p, cur.p) <= DOUBLE_TAP_DISTANCE;

/**
 * The node or edge whose label a double-click at `p` edits, or the free text to
 * edit; null on empty canvas or a free stroke.
 */
export function labelTargetAt(d: Diagram, p: Vec): ElementRef | null {
  const hit = hitTest(d, p);
  return hit && hit.type !== 'free' ? hit : null;
}
