/**
 * Pure decisions and results of the tool gestures: what a press starts with
 * each tool, marquee and eraser hit tests, resize handles, arrows and placed
 * shapes. App keeps only the wiring.
 */
import { boundingBox } from '../geometry/rect.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import { distance } from '../geometry/vec.ts';
import { polylineDistance } from '../geometry/path.ts';
import { bindEdge } from '../model/binding.ts';
import { createEdge } from '../model/diagram.ts';
import { freeTextBox } from '../model/freeText.ts';
import { MIN_NODE_SIZE } from '../model/resize.ts';
import type { ResizeHandle } from '../model/resize.ts';
import {
  emptySelection,
  isSelected,
  mergeSelection,
  selectOnly,
  toggleSelected,
} from '../model/selection.ts';
import type { ElementIds, ElementRef } from '../model/selection.ts';
import { containsPoint, outlinePolygon } from '../model/shapeGeometry.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { Diagram, DiagramEdge } from '../model/types.ts';
import { STANDARD_SIZE } from '../layout/sizing.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import { END_HANDLE_RADIUS, HANDLE_SIZE, handleCenters } from '../render/selectionGeometry.ts';
import { HIT_TOLERANCE, classifyPress, hitTest } from './gesture.ts';
import type { Tool } from './tools.ts';

export type PressTarget =
  /** Pencil: a stroke. */
  | { kind: 'draw' }
  /** Pencil: a node grabbed by its core. */
  | { kind: 'drag'; nodeId: string }
  /** Select: an element (click selects, drag moves). */
  | { kind: 'move'; hit: ElementRef }
  /** Select: a resize handle of the single selected node. */
  | { kind: 'resize'; nodeId: string; handle: ResizeHandle }
  /** Select: an end handle of the single selected edge (drag to re-connect). */
  | { kind: 'edge-end'; edgeId: string; end: EdgeEndName }
  /** Select: empty canvas (click clears, drag draws a selection frame). */
  | { kind: 'marquee' }
  | { kind: 'erase' }
  | { kind: 'arrow' }
  | { kind: 'place'; shape: ShapeKind }
  | { kind: 'text' };

export type EdgeEndName = 'source' | 'target';

/** The edge whose end handles are shown: the selection is exactly one edge. */
export function endHandlesEdge(d: Diagram, s: ElementIds): string | null {
  const only =
    s.edgeIds.length === 1 && s.nodeIds.length + s.strokeIds.length + s.textIds.length === 0;
  const id = only ? s.edgeIds[0]! : null;
  return id !== null && id in d.edges ? id : null;
}

/** The end handle of the selected edge at `p` (the nearer end wins). */
export function edgeEndAt(
  d: Diagram,
  s: ElementIds,
  p: Vec,
): { edgeId: string; end: EdgeEndName } | null {
  const edgeId = endHandlesEdge(d, s);
  if (edgeId === null) return null;
  const pts = edgePolyline(d, d.edges[edgeId]!);
  const reach = END_HANDLE_RADIUS + 5;
  const ds = distance(p, pts[0]!);
  const dt = distance(p, pts[pts.length - 1]!);
  if (Math.min(ds, dt) > reach) return null;
  return { edgeId, end: dt < ds ? 'target' : 'source' };
}

/** The node whose resize handles are shown: the selection is exactly one node. */
export function resizableNode(d: Diagram, s: ElementIds): string | null {
  const only =
    s.nodeIds.length === 1 && s.edgeIds.length + s.strokeIds.length + s.textIds.length === 0;
  const id = only ? s.nodeIds[0]! : null;
  return id !== null && id in d.nodes ? id : null;
}

/** The resize handle at `p`, if the selection shows handles. */
export function handleAt(
  d: Diagram,
  s: ElementIds,
  p: Vec,
): { nodeId: string; handle: ResizeHandle } | null {
  const nodeId = resizableNode(d, s);
  if (nodeId === null) return null;
  const reach = HANDLE_SIZE / 2 + 4;
  const hit = handleCenters(d.nodes[nodeId]!.bounds).find(
    ({ at }) => Math.abs(p.x - at.x) <= reach && Math.abs(p.y - at.y) <= reach,
  );
  return hit ? { nodeId, handle: hit.handle } : null;
}

/** What a primary press at `p` starts with `tool`. */
export function classifyToolPress(
  d: Diagram,
  tool: Tool,
  selection: ElementIds,
  p: Vec,
  drawNear: readonly Vec[] = [],
): PressTarget {
  switch (tool.kind) {
    case 'pencil':
      return classifyPress(d, p, drawNear);
    case 'select': {
      const end = edgeEndAt(d, selection, p);
      if (end) return { kind: 'edge-end', ...end };
      const handle = handleAt(d, selection, p);
      if (handle) return { kind: 'resize', ...handle };
      const hit = hitTest(d, p);
      return hit ? { kind: 'move', hit } : { kind: 'marquee' };
    }
    case 'eraser':
      return { kind: 'erase' };
    case 'arrow':
      return { kind: 'arrow' };
    case 'text':
      return { kind: 'text' };
    case 'shape':
      return { kind: 'place', shape: tool.shape };
  }
}

/**
 * The selection (and so the moved elements) when a drag starts on `hit` with
 * the Select tool: a selected element moves the whole selection; an unselected
 * one is selected alone, or added with Shift.
 */
export function moveSelection(s: ElementIds, hit: ElementRef, shift: boolean): ElementIds {
  if (isSelected(s, hit)) return s;
  return shift ? toggleSelected(s, hit) : selectOnly(hit);
}

/** Normalized rectangle spanned by two corners. */
export const rectFrom = (a: Vec, b: Vec): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

const inside = (outer: Rect, r: Rect): boolean =>
  r.x >= outer.x &&
  r.y >= outer.y &&
  r.x + r.width <= outer.x + outer.width &&
  r.y + r.height <= outer.y + outer.height;

/** Elements lying completely inside `rect` (the marquee selection). */
export function elementsInRect(d: Diagram, rect: Rect): ElementIds {
  return {
    nodeIds: Object.values(d.nodes)
      .filter((n) => inside(rect, n.bounds))
      .map((n) => n.id),
    edgeIds: Object.values(d.edges)
      .filter((e) => inside(rect, boundingBox(edgePolyline(d, e))))
      .map((e) => e.id),
    strokeIds: Object.values(d.freeStrokes)
      .filter((s) => s.points.length > 0 && inside(rect, boundingBox(s.points)))
      .map((s) => s.id),
    textIds: Object.values(d.texts)
      .filter((t) => inside(rect, freeTextBox(t)))
      .map((t) => t.id),
  };
}

/** Selection after a marquee: the elements inside, added to `base` with Shift. */
export const marqueeSelection = (
  d: Diagram,
  base: ElementIds,
  rect: Rect,
  shift: boolean,
): ElementIds => {
  const found = elementsInRect(d, rect);
  return shift ? mergeSelection(base, found) : found;
};

const rectPolygon = (r: Rect): Vec[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.width, y: r.y },
  { x: r.x + r.width, y: r.y + r.height },
  { x: r.x, y: r.y + r.height },
];

/**
 * Every element the eraser path touches: it passes within `tolerance` of an
 * edge, a free stroke or an outline, or through a node or a text box.
 */
export function elementsAlongPath(
  d: Diagram,
  path: readonly Vec[],
  tolerance = HIT_TOLERANCE,
): ElementIds {
  if (path.length === 0) return emptySelection;
  const touches = (poly: readonly Vec[], closed: boolean) =>
    polylineDistance(path, poly, closed) <= tolerance;
  return {
    nodeIds: Object.values(d.nodes)
      .filter((n) => path.some((p) => containsPoint(n, p)) || touches(outlinePolygon(n), true))
      .map((n) => n.id),
    edgeIds: Object.values(d.edges)
      .filter((e) => touches(edgePolyline(d, e), false))
      .map((e) => e.id),
    strokeIds: Object.values(d.freeStrokes)
      .filter((s) => touches(s.points, false))
      .map((s) => s.id),
    textIds: Object.values(d.texts)
      .filter((t) => {
        const b = freeTextBox(t);
        const inBox = (p: Vec) =>
          p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
        return path.some(inBox) || touches(rectPolygon(b), true);
      })
      .map((t) => t.id),
  };
}

/** Id of the edge previewed while the Arrow tool drags. */
export const PREVIEW_EDGE_ID = 'sf-preview-edge';

/**
 * The edge the Arrow tool draws from `from` to `to`: ends bind to nodes by the
 * usual rule (inside or within BIND_DISTANCE) and snap to a port; an end dropped
 * on a port dot (within PORT_HIT) locks that port. `directed` false is a plain line.
 */
export function arrowEdge(
  d: Diagram,
  from: Vec,
  to: Vec,
  directed: boolean,
  id?: string,
): DiagramEdge {
  const edge = createEdge(from, to, directed);
  return bindEdge(d, id ? { ...edge, id } : edge, { lockOnDot: true });
}

/**
 * Bounds of a shape placed by a click at `start` (standard size, centered) or by
 * a drag from `start` to `end` (that rectangle, at least MIN_NODE_SIZE a side).
 */
export function placedBounds(shape: ShapeKind, start: Vec, end?: Vec): Rect {
  if (!end || distance(start, end) === 0) {
    const { width, height } = STANDARD_SIZE[shape];
    return { x: start.x - width / 2, y: start.y - height / 2, width, height };
  }
  const r = rectFrom(start, end);
  return {
    x: end.x < start.x ? Math.min(r.x, start.x - MIN_NODE_SIZE) : r.x,
    y: end.y < start.y ? Math.min(r.y, start.y - MIN_NODE_SIZE) : r.y,
    width: Math.max(MIN_NODE_SIZE, r.width),
    height: Math.max(MIN_NODE_SIZE, r.height),
  };
}

const RESIZE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

/** The CSS cursor for a press target (what a press at the hovered point would start). */
export function cursorFor(target: PressTarget): string {
  switch (target.kind) {
    case 'drag':
    case 'move':
    case 'edge-end':
      return 'move';
    case 'resize':
      return RESIZE_CURSORS[target.handle];
    case 'marquee':
      return 'default';
    case 'text':
      return 'text';
    default:
      return 'crosshair';
  }
}
