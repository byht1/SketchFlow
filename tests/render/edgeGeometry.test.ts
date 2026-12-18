import { describe, expect, it } from 'vitest';
import { addEdge, addNode, createEdge, emptyDiagram } from '../../src/model';
import type { Diagram, DiagramEdge, DiagramNode } from '../../src/model';
import { edgePolyline } from '../../src/render/edgeGeometry';
import type { Port, ShapeKind } from '../../src/model';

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
  fromPort?: Port,
  toPort?: Port,
): DiagramEdge {
  const e = createEdge(fromPt, toPt, true);
  return {
    ...e,
    source: { nodeId: from, point: fromPt, ...(fromPort ? { port: fromPort } : {}) },
    target: { nodeId: to, point: toPt, ...(toPort ? { port: toPort } : {}) },
  };
}

const isAxisAligned = (pts: { x: number; y: number }[]) =>
  pts
    .slice(1)
    .every((p, i) => Math.abs(p.x - pts[i]!.x) < 1e-9 || Math.abs(p.y - pts[i]!.y) < 1e-9);

const withNodes = (...nodes: DiagramNode[]): Diagram => nodes.reduce(addNode, emptyDiagram());

describe('edgePolyline', () => {
  it('uses stored points for unbound ends', () => {
    const e = createEdge({ x: 1, y: 2 }, { x: 30, y: 40 }, false);
    expect(edgePolyline(emptyDiagram(), e)).toEqual([
      { x: 1, y: 2 },
      { x: 30, y: 40 },
    ]);
  });

  it('draws facing ports on one line straight, port to port', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 0));
    expect(edgePolyline(d, bound('a', 'b', undefined, undefined, 'E', 'W'))).toEqual([
      { x: 100, y: 30 },
      { x: 300, y: 30 },
    ]);
  });

  it('ends exactly on the ports of ellipses and diamonds', () => {
    const d = withNodes(node('a', 'ellipse', 0, 0), node('b', 'diamond', 0, 300));
    const pts = edgePolyline(d, bound('a', 'b', undefined, undefined, 'S', 'N'));
    expect(pts).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 300 },
    ]);
  });

  it('uses the stored ports even when they do not face each other', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 300));
    const pts = edgePolyline(d, bound('a', 'b', undefined, undefined, 'E', 'E'));
    expect(pts[0]).toEqual({ x: 100, y: 30 });
    expect(pts.at(-1)).toEqual({ x: 100, y: 330 });
    expect(isAxisAligned(pts)).toBe(true);
    expect(pts.length).toBeGreaterThan(2);
  });

  it('enters a cylinder side cleanly, along the port direction', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'cylinder', 300, 200));
    const pts = edgePolyline(d, bound('a', 'b', undefined, undefined, 'E', 'W'));
    expect(pts.at(-1)).toEqual({ x: 300, y: 230 });
    const before = pts.at(-2)!;
    expect(before.y).toBe(230);
    expect(before.x).toBeLessThanOrEqual(300 - 16);
    expect(isAxisAligned(pts)).toBe(true);
  });

  it('draws a straight line from a port to a free end', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0));
    const pts = edgePolyline(d, bound('a', null, { x: 0, y: 0 }, { x: 80, y: 400 }, 'S'));
    expect(pts).toEqual([
      { x: 50, y: 60 },
      { x: 80, y: 400 },
    ]);
  });

  it('picks the port facing the other end for data without a port', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 0));
    expect(edgePolyline(d, bound('a', 'b'))).toEqual([
      { x: 100, y: 30 },
      { x: 300, y: 30 },
    ]);
  });

  it('runs from port to port through layout waypoints', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 300));
    const e = {
      ...bound('a', 'b', undefined, undefined, 'S', 'N'),
      waypoints: [
        { x: 50, y: 60 },
        { x: 50, y: 200 },
        { x: 350, y: 200 },
        { x: 350, y: 300 },
      ],
    };
    expect(edgePolyline(d, e)).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 200 },
      { x: 350, y: 200 },
      { x: 350, y: 300 },
    ]);
  });

  it('adds a corner when a waypoint is off the port axis (stays orthogonal)', () => {
    const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 300));
    const e = {
      ...bound('a', 'b', undefined, undefined, 'S', 'W'),
      waypoints: [
        { x: 30, y: 200 },
        { x: 200, y: 200 },
      ],
    };
    const pts = edgePolyline(d, e);
    expect(isAxisAligned(pts)).toBe(true);
    expect(pts[0]).toEqual({ x: 50, y: 60 });
    expect(pts[1]).toEqual({ x: 50, y: 200 });
    expect(pts.at(-1)).toEqual({ x: 300, y: 330 });
  });

  it('falls back to the stored point if the bound node is missing', () => {
    const e = bound('gone', null, { x: 5, y: 5 }, { x: 9, y: 9 });
    expect(edgePolyline(emptyDiagram(), e)[0]).toEqual({ x: 5, y: 5 });
  });

  it('follows a node that moved, on the same port', () => {
    const a = node('a', 'rectangle', 0, 0);
    const d1 = addEdge(
      withNodes(a, node('b', 'rectangle', 300, 0)),
      bound('a', 'b', undefined, undefined, 'E', 'W'),
    );
    const e = Object.values(d1.edges)[0]!;
    const d2 = addNode(d1, { ...a, bounds: { ...a.bounds, y: 200 } });
    const pts = edgePolyline(d2, e);
    expect(pts[0]).toEqual({ x: 100, y: 230 });
    expect(pts.at(-1)).toEqual({ x: 300, y: 30 });
    expect(isAxisAligned(pts)).toBe(true);
  });
});
