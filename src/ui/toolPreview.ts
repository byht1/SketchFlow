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
import type { Diagram } from '../model/types.ts';
import {
  PREVIEW_EDGE_ID,
  arrowEdge,
  elementsAlongPath,
  marqueeSelection,
  placedBounds,
  rectFrom,
} from './toolGestures.ts';

export type Gesture =
  /** Moving elements (pencil node drag or Select tool). */
  | { kind: 'move'; targets: ElementIds; dx: number; dy: number }
  | {
      kind: 'resize';
      nodeId: string;
      handle: ResizeHandle;
      dx: number;
      dy: number;
      keepAspect: boolean;
    }
  /** `base` is the selection when the drag started (kept with Shift). */
  | { kind: 'marquee'; base: ElementIds; start: Vec; end: Vec; shift: boolean }
  | { kind: 'erase'; path: Vec[] }
  | { kind: 'arrow'; from: Vec; to: Vec; directed: boolean }
  | { kind: 'place'; shape: ShapeKind; start: Vec; end: Vec }
  /** A shape dragged from the library; `center` is null while off the canvas. */
  | { kind: 'drop'; shape: ShapeKind; center: Vec | null };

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
