import { describe, expect, it } from 'vitest';
import { addEdge, addFreeStroke, addNode, createEdge, emptyDiagram } from '../../src/model';
import type { Diagram, DiagramEdge, DiagramNode } from '../../src/model';
import { deleteElements, moveElements, moveFreeStrokes, moveNodes } from '../../src/model/edit';
import { edgePolyline } from '../../src/render/edgeGeometry';

const rect = (id: string, x: number, y: number): DiagramNode => ({
  id,
  shape: 'rectangle',
  bounds: { x, y, width: 100, height: 60 },
  label: '',
});

function edge(
  id: string,
  from: string | null,
  to: string | null,
  waypoints = [] as DiagramEdge['waypoints'],
): DiagramEdge {
  const e = createEdge({ x: 0, y: 500 }, { x: 10, y: 500 }, true);
  return {
    ...e,
    id,
    source: { ...e.source, nodeId: from },
    target: { ...e.target, nodeId: to },
    waypoints,
  };
}

function sample(): Diagram {
  let d = emptyDiagram();
  d = addNode(d, rect('a', 0, 0));
  d = addNode(d, rect('b', 300, 0));
  d = addNode(d, rect('c', 0, 300));
  d = addEdge(d, edge('ab', 'a', 'b'));
  d = addEdge(d, edge('bc', 'b', 'c', [{ x: 350, y: 200 }]));
  d = addEdge(d, edge('free', null, null));
  d = addFreeStroke(d, {
    id: 's',
    points: [
      { x: 1, y: 1 },
      { x: 5, y: 5 },
    ],
  });
  return d;
}

describe('moveNodes', () => {
  it('moves nodes immutably and keeps ids', () => {
    const d = sample();
    const m = moveNodes(d, ['a'], 10, 20);
    expect(m.nodes.a!.bounds).toMatchObject({ x: 10, y: 20 });
    expect(d.nodes.a!.bounds).toMatchObject({ x: 0, y: 0 });
    expect(Object.keys(m.nodes)).toEqual(Object.keys(d.nodes));
    expect(m.nodes.b).toBe(d.nodes.b);
  });

  it('makes bound edges follow on the same ports (via edgePolyline)', () => {
    const d = sample();
    const ab = d.edges.ab!;
    const ported = {
      ...d,
      edges: {
        ...d.edges,
        ab: {
          ...ab,
          source: { ...ab.source, port: 'E' as const },
          target: { ...ab.target, port: 'W' as const },
        },
      },
    };
    const m = moveNodes(ported, ['b'], 0, 100);
    expect(m.edges.ab!.source.port).toBe('E');
    expect(m.edges.ab!.target.port).toBe('W');
    const pts = edgePolyline(m, m.edges.ab!);
    // From a's E port to b's W port, which moved down with b.
    expect(pts[0]).toEqual({ x: 100, y: 30 });
    expect(pts.at(-1)).toEqual({ x: 300, y: 130 });
    expect(pts.slice(1).every((p, i) => p.x === pts[i]!.x || p.y === pts[i]!.y)).toBe(true);
  });

  it('clears waypoints of edges bound to a moved node', () => {
    const m = moveNodes(sample(), ['c'], 5, 5);
    expect(m.edges.bc!.waypoints).toEqual([]);
  });

  it('translates waypoints when both ends move together', () => {
    const m = moveNodes(sample(), ['b', 'c'], 5, 5);
    expect(m.edges.bc!.waypoints).toEqual([{ x: 355, y: 205 }]);
  });

  it('returns the same diagram for a no-op', () => {
    const d = sample();
    expect(moveNodes(d, ['a'], 0, 0)).toBe(d);
    expect(moveNodes(d, [], 4, 4)).toBe(d);
    expect(moveNodes(d, ['missing'], 4, 4)).toBe(d);
  });
});

describe('moveFreeStrokes / moveElements', () => {
  it('moves free strokes', () => {
    const m = moveFreeStrokes(sample(), ['s'], 2, 3);
    expect(m.freeStrokes.s!.points).toEqual([
      { x: 3, y: 4 },
      { x: 7, y: 8 },
    ]);
  });

  it('moves a mixed selection, including unbound ends of selected edges', () => {
    const m = moveElements(
      sample(),
      { nodeIds: ['a'], edgeIds: ['free'], strokeIds: ['s'], textIds: [] },
      10,
      0,
    );
    expect(m.nodes.a!.bounds.x).toBe(10);
    expect(m.edges.free!.source.point).toEqual({ x: 10, y: 500 });
    expect(m.edges.free!.target.point).toEqual({ x: 20, y: 500 });
    expect(m.freeStrokes.s!.points[0]).toEqual({ x: 11, y: 1 });
  });
});

describe('deleteElements', () => {
  it('deletes a node and cascades to its bound edges', () => {
    const m = deleteElements(sample(), { nodeIds: ['b'] });
    expect(Object.keys(m.nodes).sort()).toEqual(['a', 'c']);
    expect(Object.keys(m.edges)).toEqual(['free']);
  });

  it('deletes edges and free strokes', () => {
    const m = deleteElements(sample(), { edgeIds: ['ab'], strokeIds: ['s'], textIds: [] });
    expect(m.edges.ab).toBeUndefined();
    expect(m.freeStrokes.s).toBeUndefined();
    expect(Object.keys(m.nodes)).toHaveLength(3);
  });

  it('returns the same diagram when nothing is deleted', () => {
    const d = sample();
    expect(deleteElements(d, {})).toBe(d);
    expect(deleteElements(d, { nodeIds: ['missing'] })).toBe(d);
  });
});
