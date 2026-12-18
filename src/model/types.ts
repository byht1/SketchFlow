import type { Rect, Vec } from '../geometry/types.ts';
import type { Port } from './ports.ts';
import type { ShapeKind } from './shapeKinds.ts';

/**
 * Explicit colours, each `#rrggbb` (lower case). A missing property means "auto":
 * follow the theme (the light export palette in exports).
 */
export interface NodeStyle {
  stroke?: string;
  fill?: string;
  text?: string;
}

export interface EdgeStyle {
  stroke?: string;
  text?: string;
}

export interface StrokeStyle {
  stroke?: string;
}

export interface TextStyle {
  text?: string;
}

export interface DiagramNode {
  id: string;
  shape: ShapeKind;
  bounds: Rect;
  label: string;
  style?: NodeStyle;
}

/**
 * One end of an edge. Unbound (`nodeId` null): drawn at `point`. Bound: drawn at
 * the node's `port` (required whenever `nodeId` is set; `point` then only records
 * where the end was drawn). `portLocked` marks a port the user chose on purpose
 * (dragged the end onto it, or drew onto its dot with the Arrow tool); Align keeps
 * locked ports and may re-pick the others to suit the layout direction.
 */
export interface EdgeEnd {
  nodeId: string | null;
  point: Vec;
  port?: Port;
  portLocked?: boolean;
}

export interface DiagramEdge {
  id: string;
  source: EdgeEnd;
  target: EdgeEnd;
  /** Arrow (true) vs plain line (false). */
  directed: boolean;
  /** Bend points from layout; [] = straight. */
  waypoints: Vec[];
  label: string;
  /**
   * Center of the label as placed by layout. Only meaningful while the edge has
   * layout `waypoints`; otherwise the label sits at the polyline's midpoint.
   */
  labelPos?: Vec;
  style?: EdgeStyle;
}

/**
 * A hand-drawn stroke that is not a diagram element. `pending`: a raw stroke that
 * waits for formatting (Sketch mode, or a recognition delay): its `points` are the
 * raw pointer samples in drawing order, and the `freeStrokes` key order is the
 * drawing order. Formatting recognizes pending strokes together (see
 * `ui/formatPending.ts`); a stroke that stays unrecognized loses the flag.
 */
export interface FreeStroke {
  id: string;
  points: Vec[];
  style?: StrokeStyle;
  pending?: true;
}

/**
 * A text label on its own, not attached to a node or an edge. `position` is the
 * center of the text block. Layout ignores free text, like free strokes.
 */
export interface FreeText {
  id: string;
  position: Vec;
  /** Never empty: clearing the text deletes the element. May have several lines. */
  text: string;
  style?: TextStyle;
}

export type LayoutDirection = 'DOWN' | 'RIGHT';

export interface Diagram {
  nodes: Record<string, DiagramNode>;
  edges: Record<string, DiagramEdge>;
  freeStrokes: Record<string, FreeStroke>;
  texts: Record<string, FreeText>;
  settings: { direction: LayoutDirection; autoLayout: boolean };
}
