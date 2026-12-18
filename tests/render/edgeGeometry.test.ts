import { describe, expect, it } from 'vitest';
import { addEdge, addNode, createEdge, emptyDiagram } from '../../src/model';
import type { Diagram, DiagramEdge, DiagramNode } from '../../src/model';
import { edgePolyline } from '../../src/render/edgeGeometry';
import type { ShapeKind } from '../../src/recognition';

const node = (id: string, shape: ShapeKind, x: number, y: number): DiagramNode => ({
  id,
  shape,
  bounds: { x, y, width: 100, height: 60 },
  label: '',
});

function bound(
  from: string | null,
  to: string | null,
  fromPt = { x: 0, y: 0 },
  toPt = { x: 0, y: 0 },
): DiagramEdge {
  const e = createEdge(fromPt, toPt, true);
  return {
    ...e,
    source: { nodeId: from, point: fromPt },
    target: { nodeId: to, point: toPt },
  };
}

const withNodes = (...nodes: DiagramNode[]): Diagram => nodes.reduce(addNode, emptyDiagram());

describe('edgePolyline', () => {
  it('uses stored points for unbound ends', () => {
    const e = createEdge({ x: 1, y: 2 }, { x: 30, y: 40 }, false);
    expect(edgePolyline(emptyDiagram(), e)).toEqual([
      { x: 1, y: 2 },
      { x: 30, y: 40 },
    ]);
  });

  it('clips two bound rectangles at facing sides', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 0));
    expect(edgePolyline(d, bound('a', 'b'))).toEqual([
      { x: 100, y: 30 },
      { x: 300, y: 30 },
    ]);
  });

  it('clips ellipses and diamonds on their outline', () => {
    const d = withNodes(node('a', 'ellipse', 0, 0), node('b', 'diamond', 0, 300));
    const [s, t] = edgePolyline(d, bound('a', 'b'));
    expect(s).toEqual({ x: 50, y: 60 });
    expect(t).toEqual({ x: 50, y: 300 });
  });

  it('aims a bound end at the other, unbound end', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0));
    const pts = edgePolyline(d, bound('a', null, { x: 0, y: 0 }, { x: 50, y: 400 }));
    expect(pts).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 400 },
    ]);
  });

  it('aims bound ends at the nearest waypoint when waypoints exist', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 300));
    const e = {
      ...bound('a', 'b'),
      waypoints: [
        { x: 50, y: 200 },
        { x: 350, y: 200 },
      ],
    };
    expect(edgePolyline(d, e)).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 200 },
      { x: 350, y: 200 },
      { x: 350, y: 300 },
    ]);
  });

  it('falls back to the stored point if the bound node is missing', () => {
    const e = bound('gone', null, { x: 5, y: 5 }, { x: 9, y: 9 });
    expect(edgePolyline(emptyDiagram(), e)[0]).toEqual({ x: 5, y: 5 });
  });

  it('follows a node that moved', () => {
    const a = node('a', 'rectangle', 0, 0);
    const d1 = addEdge(withNodes(a, node('b', 'rectangle', 300, 0)), bound('a', 'b'));
    const e = Object.values(d1.edges)[0]!;
    const d2 = addNode(d1, { ...a, bounds: { ...a.bounds, y: 200 } });
    expect(edgePolyline(d2, e)[0]).toEqual({ x: 95, y: 200 });
  });
});
