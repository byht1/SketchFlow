/**
 * Pure operations on an immutable `Diagram`. Every op returns a new diagram and
 * never mutates its input, so snapshots can go straight into undo history.
 */
import type { Rect, Vec } from '../geometry/types.ts';
import { distance } from '../geometry/vec.ts';
import type { ShapeKind } from './shapeKinds.ts';
import { createId } from '../shared/id.ts';
import type { Diagram, DiagramEdge, DiagramNode, FreeStroke } from './types.ts';

export function emptyDiagram(): Diagram {
  return {
    nodes: {},
    edges: {},
    freeStrokes: {},
    texts: {},
    settings: { direction: 'DOWN', autoLayout: false },
  };
}

const copyVec = (v: Vec): Vec => ({ x: v.x, y: v.y });

export function createNode(shape: ShapeKind, bounds: Rect, label = ''): DiagramNode {
  return { id: createId('n'), shape, bounds: { ...bounds }, label };
}

/** An edge with both ends unbound (`nodeId: null`); binding is added in a later stage. */
export function createEdge(from: Vec, to: Vec, directed: boolean): DiagramEdge {
  return {
    id: createId('e'),
    source: { nodeId: null, point: copyVec(from) },
    target: { nodeId: null, point: copyVec(to) },
    directed,
    waypoints: [],
    label: '',
  };
}

export function createFreeStroke(points: readonly Vec[]): FreeStroke {
  return { id: createId('f'), points: points.map(copyVec) };
}

/** A raw stroke that waits for formatting (see `FreeStroke.pending`). */
export function createPendingStroke(points: readonly Vec[]): FreeStroke {
  return { ...createFreeStroke(points), pending: true };
}

/** Pending strokes in drawing order. */
export const pendingStrokes = (d: Diagram): FreeStroke[] =>
  Object.values(d.freeStrokes).filter((s) => s.pending === true);

export const hasPending = (d: Diagram): boolean =>
  Object.values(d.freeStrokes).some((s) => s.pending === true);

export function addNode(d: Diagram, node: DiagramNode): Diagram {
  return { ...d, nodes: { ...d.nodes, [node.id]: node } };
}

export function addEdge(d: Diagram, edge: DiagramEdge): Diagram {
  return { ...d, edges: { ...d.edges, [edge.id]: edge } };
}

export function addFreeStroke(d: Diagram, stroke: FreeStroke): Diagram {
  return { ...d, freeStrokes: { ...d.freeStrokes, [stroke.id]: stroke } };
}

/** Patch one edge; returns `d` unchanged if the edge does not exist. */
export function updateEdge(
  d: Diagram,
  id: string,
  patch: Partial<Omit<DiagramEdge, 'id'>>,
): Diagram {
  const edge = d.edges[id];
  if (!edge) return d;
  return { ...d, edges: { ...d.edges, [id]: { ...edge, ...patch } } };
}

/**
 * Two-stroke arrow: the line edge becomes directed, from `from` to `to`
 * (the end where the head was drawn).
 */
export function convertLineToArrow(d: Diagram, edgeId: string, from: Vec, to: Vec): Diagram {
  const edge = d.edges[edgeId];
  if (!edge) return d;
  // Keep each end's binding with the end it belongs to: swap ends if `from` is the old target.
  const swap = distance(from, edge.target.point) < distance(from, edge.source.point);
  const [source, target] = swap ? [edge.target, edge.source] : [edge.source, edge.target];
  return updateEdge(d, edgeId, {
    directed: true,
    source: { ...source, point: copyVec(from) },
    target: { ...target, point: copyVec(to) },
  });
}

/** Remove all content; settings stay. Returns `d` itself if it is already empty (a no-op). */
export function clearDiagram(d: Diagram): Diagram {
  if (isDiagramEmpty(d)) return d;
  return { ...emptyDiagram(), settings: { ...d.settings } };
}

export const isDiagramEmpty = (d: Diagram): boolean =>
  Object.keys(d.nodes).length +
    Object.keys(d.edges).length +
    Object.keys(d.freeStrokes).length +
    Object.keys(d.texts).length ===
  0;
