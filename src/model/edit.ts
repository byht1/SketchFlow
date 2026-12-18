/**
 * Pure move and delete operations. Like the ops in diagram.ts they never mutate
 * their input, keep element ids, and return the same diagram object for a no-op
 * (so History can skip it).
 */
import type { Vec } from '../geometry/types.ts';
import type { ElementIds } from './selection.ts';
import type { Diagram, DiagramEdge, EdgeEnd } from './types.ts';

const shift = (p: Vec, dx: number, dy: number): Vec => ({ x: p.x + dx, y: p.y + dy });

/**
 * Move nodes, free strokes, free texts and the unbound ends of selected edges by (dx, dy).
 *
 * Edges bound to a moved node follow it automatically (see edgePolyline). Layout
 * waypoints (and label position) of an affected edge are translated when the whole
 * edge moves (every end moves), otherwise cleared so the edge reverts to a straight
 * line.
 */
export function moveElements(
  d: Diagram,
  ids: Partial<ElementIds>,
  dx: number,
  dy: number,
): Diagram {
  if (dx === 0 && dy === 0) return d;
  const nodeIds = new Set((ids.nodeIds ?? []).filter((id) => id in d.nodes));
  const edgeIds = new Set((ids.edgeIds ?? []).filter((id) => id in d.edges));
  const strokeIds = (ids.strokeIds ?? []).filter((id) => id in d.freeStrokes);
  const textIds = (ids.textIds ?? []).filter((id) => id in d.texts);
  if (nodeIds.size + edgeIds.size + strokeIds.length + textIds.length === 0) return d;

  const texts = { ...d.texts };
  for (const id of textIds) {
    const t = texts[id]!;
    texts[id] = { ...t, position: shift(t.position, dx, dy) };
  }

  const nodes = { ...d.nodes };
  for (const id of nodeIds) {
    const n = nodes[id]!;
    nodes[id] = { ...n, bounds: { ...n.bounds, x: n.bounds.x + dx, y: n.bounds.y + dy } };
  }

  const freeStrokes = { ...d.freeStrokes };
  for (const id of strokeIds) {
    const s = freeStrokes[id]!;
    freeStrokes[id] = { ...s, points: s.points.map((p) => shift(p, dx, dy)) };
  }

  let edgesChanged = false;
  const edges: Record<string, DiagramEdge> = {};
  for (const [id, e] of Object.entries(d.edges)) {
    const selected = edgeIds.has(id);
    const boundMoves = (end: EdgeEnd) => end.nodeId !== null && nodeIds.has(end.nodeId);
    const endMoves = (end: EdgeEnd) => boundMoves(end) || (selected && end.nodeId === null);
    const sourceMoves = endMoves(e.source);
    const targetMoves = endMoves(e.target);
    if (!sourceMoves && !targetMoves) {
      edges[id] = e;
      continue;
    }
    edgesChanged = true;
    const moveUnbound = (end: EdgeEnd): EdgeEnd =>
      selected && end.nodeId === null ? { ...end, point: shift(end.point, dx, dy) } : end;
    const whole = sourceMoves && targetMoves;
    const waypoints = whole ? e.waypoints.map((p) => shift(p, dx, dy)) : [];
    const next: DiagramEdge = {
      ...e,
      source: moveUnbound(e.source),
      target: moveUnbound(e.target),
      waypoints,
    };
    // The layout label position belongs to the route: it moves with it or goes.
    if (e.labelPos && whole) next.labelPos = shift(e.labelPos, dx, dy);
    else delete next.labelPos;
    edges[id] = next;
  }

  return {
    ...d,
    nodes: nodeIds.size > 0 ? nodes : d.nodes,
    edges: edgesChanged ? edges : d.edges,
    freeStrokes: strokeIds.length > 0 ? freeStrokes : d.freeStrokes,
    texts: textIds.length > 0 ? texts : d.texts,
  };
}

export const moveNodes = (d: Diagram, ids: readonly string[], dx: number, dy: number): Diagram =>
  moveElements(d, { nodeIds: [...ids] }, dx, dy);

export const moveFreeStrokes = (
  d: Diagram,
  ids: readonly string[],
  dx: number,
  dy: number,
): Diagram => moveElements(d, { strokeIds: [...ids] }, dx, dy);

/**
 * Delete elements. Deleting a node also deletes every edge bound to it: an edge
 * without its node would dangle at a stale point, and undo restores both at once.
 */
export function deleteElements(d: Diagram, ids: Partial<ElementIds>): Diagram {
  const nodeIds = new Set((ids.nodeIds ?? []).filter((id) => id in d.nodes));
  const strokeIds = (ids.strokeIds ?? []).filter((id) => id in d.freeStrokes);
  const edgeIds = new Set((ids.edgeIds ?? []).filter((id) => id in d.edges));
  const textIds = new Set((ids.textIds ?? []).filter((id) => id in d.texts));
  for (const e of Object.values(d.edges)) {
    if (
      (e.source.nodeId !== null && nodeIds.has(e.source.nodeId)) ||
      (e.target.nodeId !== null && nodeIds.has(e.target.nodeId))
    )
      edgeIds.add(e.id);
  }
  if (nodeIds.size + edgeIds.size + strokeIds.length + textIds.size === 0) return d;

  const without = <T>(rec: Record<string, T>, drop: { has(id: string): boolean }) =>
    Object.fromEntries(Object.entries(rec).filter(([id]) => !drop.has(id)));
  return {
    ...d,
    nodes: nodeIds.size > 0 ? without(d.nodes, nodeIds) : d.nodes,
    edges: edgeIds.size > 0 ? without(d.edges, edgeIds) : d.edges,
    freeStrokes: strokeIds.length > 0 ? without(d.freeStrokes, new Set(strokeIds)) : d.freeStrokes,
    texts: textIds.size > 0 ? without(d.texts, textIds) : d.texts,
  };
}
