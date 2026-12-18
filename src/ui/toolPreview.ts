/**
 * A tool gesture in progress, what it shows meanwhile, and what it does on
 * release. Pure: App stores the gesture, draws `gestureView` and commits
 * `gestureResult` as one history entry.
 */
import type { Rect, Vec } from '../geometry/types.ts';
import { distance } from '../geometry/vec.ts';
import { addEdge, addNode, createNode } from '../model/diagram.ts';
import { deleteElements, moveElements } from '../model/edit.ts';
import { resizeBounds, setNodeBounds } from '../model/resize.ts';
import type { ResizeHandle } from '../model/resize.ts';
import { isSelectionEmpty, selectOnly } from '../model/selection.ts';
import type { ElementIds } from '../model/selection.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { Diagram, EdgeEnd } from '../model/types.ts';
import type { PortSnap } from '../render/portHints.ts';
import { reconnectEnd } from '../model/binding.ts';
import { movingBox, snapMove, snapResize, snapTargets } from './guides.ts';
import type { SnapGuides, SnapOptions } from './guides.ts';
import type { EdgeEndName } from './toolGestures.ts';
import {
  PREVIEW_EDGE_ID,
  arrowEdge,
  elementsAlongPath,
  marqueeSelection,
  placedBounds,
  rectFrom,
} from './toolGestures.ts';

/**
 * Move, resize and placement gestures carry the alignment guides to draw once
 * `snapGesture` has snapped them (undefined: no snapping).
 */
export type Gesture =
  /** Moving elements (pencil node drag or Select tool). */
  | { kind: 'move'; targets: ElementIds; dx: number; dy: number; guides?: SnapGuides }
  | {
      kind: 'resize';
      nodeId: string;
      handle: ResizeHandle;
      dx: number;
      dy: number;
      keepAspect: boolean;
      guides?: SnapGuides;
    }
  /** `base` is the selection when the drag started (kept with Shift). */
  | { kind: 'marquee'; base: ElementIds; start: Vec; end: Vec; shift: boolean }
  | { kind: 'erase'; path: Vec[] }
  | { kind: 'arrow'; from: Vec; to: Vec; directed: boolean }
  /** Dragging an end of an edge (Select tool) to another port, node or empty space. */
  | { kind: 'edge-end'; edgeId: string; end: EdgeEndName; to: Vec }
  | { kind: 'place'; shape: ShapeKind; start: Vec; end: Vec; guides?: SnapGuides }
  /** A shape dragged from the library; `center` is null while off the canvas. */
  | { kind: 'drop'; shape: ShapeKind; center: Vec | null; guides?: SnapGuides };

const offset = (p: Vec, dx: number, dy: number): Vec => ({ x: p.x + dx, y: p.y + dy });

/**
 * `g` snapped to the alignment guides of the other boxes in `d` (see guides.ts):
 * the move, the resize offset or the placed shape is corrected and `guides` set.
 * Other gestures, and every gesture with snapping disabled, come back unsnapped.
 * Pure: call it with the raw pointer gesture on every move and on release.
 */
export function snapGesture(d: Diagram, g: Gesture, opts: SnapOptions): Gesture {
  const off = opts.enabled === false;
  switch (g.kind) {
    case 'move': {
      const box = movingBox(d, g.targets);
      if (off || !box) return { ...g, guides: undefined };
      const moved = { ...box, x: box.x + g.dx, y: box.y + g.dy };
      const s = snapMove(moved, snapTargets(d, g.targets), opts);
      return { ...g, dx: g.dx + s.dx, dy: g.dy + s.dy, guides: s.guides };
    }
    case 'resize': {
      const node = d.nodes[g.nodeId];
      if (off || !node) return { ...g, guides: undefined };
      const targets = snapTargets(d, { nodeIds: [g.nodeId] });
      const s = snapResize(node.bounds, g.handle, g.dx, g.dy, g.keepAspect, targets, opts);
      return { ...g, dx: s.dx, dy: s.dy, guides: s.guides };
    }
    case 'place': {
      if (off) return { ...g, guides: undefined };
      const targets = snapTargets(d);
      if (distance(g.start, g.end) === 0) {
        // A click: the standard-size shape centered on the point moves as a whole.
        const s = snapMove(placedBounds(g.shape, g.start), targets, opts);
        const start = offset(g.start, s.dx, s.dy);
        return { ...g, start, end: start, guides: s.guides };
      }
      // A drag: the corner under the pointer moves like a resize handle.
      const handle =
        `${g.end.y < g.start.y ? 'n' : 's'}${g.end.x < g.start.x ? 'w' : 'e'}` as const;
      const s = snapResize(
        placedBounds(g.shape, g.start, g.end),
        handle,
        0,
        0,
        false,
        targets,
        opts,
      );
      const end = {
        x: g.end.x < g.start.x ? s.rect.x : s.rect.x + s.rect.width,
        y: g.end.y < g.start.y ? s.rect.y : s.rect.y + s.rect.height,
      };
      return { ...g, end, guides: s.guides };
    }
    case 'drop': {
      if (off || !g.center) return { ...g, guides: undefined };
      const s = snapMove(placedBounds(g.shape, g.center), snapTargets(d), opts);
      return { ...g, center: offset(g.center, s.dx, s.dy), guides: s.guides };
    }
    default:
      return g;
  }
}

/** The alignment guides to draw for the gesture, if any. */
export const gestureGuides = (g: Gesture | null): SnapGuides | null =>
  g && 'guides' in g && g.guides ? g.guides : null;

/** Bounds of the resized node. */
const resized = (d: Diagram, g: Extract<Gesture, { kind: 'resize' }>): Rect | null => {
  const node = d.nodes[g.nodeId];
  return node ? resizeBounds(node.bounds, g.handle, g.dx, g.dy, g.keepAspect) : null;
};

/** The diagram to draw while the gesture runs (history is untouched). */
export function gestureView(d: Diagram, g: Gesture | null): Diagram {
  if (!g) return d;
  switch (g.kind) {
    case 'move':
      return moveElements(d, g.targets, g.dx, g.dy);
    case 'resize': {
      const b = resized(d, g);
      return b ? setNodeBounds(d, g.nodeId, b) : d;
    }
    case 'erase':
      return deleteElements(d, elementsAlongPath(d, g.path));
    case 'arrow':
      return distance(g.from, g.to) === 0
        ? d
        : addEdge(d, arrowEdge(d, g.from, g.to, g.directed, PREVIEW_EDGE_ID));
    case 'edge-end':
      return reconnectEnd(d, g.edgeId, g.end, g.to);
    default:
      return d;
  }
}

/** The selection to show while the gesture runs. */
export const gestureSelection = (d: Diagram, g: Gesture | null, s: ElementIds): ElementIds =>
  g?.kind === 'marquee' ? marqueeSelection(d, g.base, rectFrom(g.start, g.end), g.shift) : s;

/** The dashed shape outline previewing a placed or dropped shape. */
export function gestureGhost(g: Gesture | null): { shape: ShapeKind; bounds: Rect } | null {
  if (g?.kind === 'place') return { shape: g.shape, bounds: placedBounds(g.shape, g.start, g.end) };
  if (g?.kind === 'drop' && g.center)
    return { shape: g.shape, bounds: placedBounds(g.shape, g.center) };
  return null;
}

export interface GestureResult {
  /** The diagram after the gesture (`d` itself if nothing changed). */
  diagram: Diagram;
  /** The new selection, or undefined to keep the current one. */
  selection?: ElementIds;
  /** A node or an edge was created: re-align in Auto mode. */
  created: boolean;
}

/** What releasing the gesture does. */
export function gestureResult(d: Diagram, g: Gesture): GestureResult {
  switch (g.kind) {
    case 'move':
      return { diagram: moveElements(d, g.targets, g.dx, g.dy), created: false };
    case 'resize': {
      const b = resized(d, g);
      return { diagram: b ? setNodeBounds(d, g.nodeId, b) : d, created: false };
    }
    case 'marquee':
      return {
        diagram: d,
        selection: marqueeSelection(d, g.base, rectFrom(g.start, g.end), g.shift),
        created: false,
      };
    case 'erase': {
      const ids = elementsAlongPath(d, g.path);
      return isSelectionEmpty(ids)
        ? { diagram: d, created: false }
        : { diagram: deleteElements(d, ids), created: false };
    }
    case 'arrow': {
      if (distance(g.from, g.to) === 0) return { diagram: d, created: false };
      const edge = arrowEdge(d, g.from, g.to, g.directed);
      return {
        diagram: addEdge(d, edge),
        selection: selectOnly({ type: 'edge', id: edge.id }),
        created: true,
      };
    }
    case 'edge-end':
      return { diagram: reconnectEnd(d, g.edgeId, g.end, g.to), created: false };
    case 'place':
    case 'drop': {
      const ghost = gestureGhost(g);
      if (!ghost) return { diagram: d, created: false };
      const node = createNode(g.shape, ghost.bounds);
      return {
        diagram: addNode(d, node),
        selection: selectOnly({ type: 'node', id: node.id }),
        created: true,
      };
    }
  }
}

/**
 * Pointer and snap target of a gesture that places an edge end (Arrow tool,
 * dragging an edge end), for the port dots; null for other gestures. `view` is
 * `gestureView(d, g)`.
 */
export function gesturePortSnap(
  view: Diagram,
  g: Gesture | null,
): { pointer: Vec; snap: PortSnap | null } | null {
  if (g?.kind === 'arrow') {
    const end = view.edges[PREVIEW_EDGE_ID]?.target;
    return { pointer: g.to, snap: endSnap(end) };
  }
  if (g?.kind === 'edge-end')
    return { pointer: g.to, snap: endSnap(view.edges[g.edgeId]?.[g.end]) };
  return null;
}

const endSnap = (end: EdgeEnd | undefined): PortSnap | null =>
  end && end.nodeId !== null && end.port ? { nodeId: end.nodeId, port: end.port } : null;
