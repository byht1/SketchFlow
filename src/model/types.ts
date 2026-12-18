import type { Rect, Vec } from '../geometry/types.ts';
import type { ShapeKind } from '../recognition/types.ts';

export interface DiagramNode {
  id: string;
  shape: ShapeKind;
  bounds: Rect;
  label: string;
}

/** `point` is used when `nodeId` is null (an unbound end). */
export interface EdgeEnd {
  nodeId: string | null;
  point: Vec;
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
}

export interface FreeStroke {
  id: string;
  points: Vec[];
}

export type LayoutDirection = 'DOWN' | 'RIGHT';

export interface Diagram {
  nodes: Record<string, DiagramNode>;
  edges: Record<string, DiagramEdge>;
  freeStrokes: Record<string, FreeStroke>;
  settings: { direction: LayoutDirection; autoLayout: boolean };
}
