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

  describe('orthogonal routes (waypoints)', () => {
    const isAxisAligned = (pts: { x: number; y: number }[]) =>
      pts.slice(1).every((p, i) => p.x === pts[i]!.x || Math.abs(p.y - pts[i]!.y) < 1e-9);

    it('keeps an off-center vertical entry axis-aligned for every shape', () => {
      for (const shape of ['rectangle', 'ellipse', 'diamond'] as const) {
        const d = withNodes(node('a', 'rectangle', 0, 0), node('b', shape, 0, 200));
        // Enters b from above at x = 30 (center is x = 50).
        const e = {
          ...bound('a', 'b'),
          waypoints: [
            { x: 30, y: 60 },
            { x: 30, y: 200 },
          ],
        };
        const pts = edgePolyline(d, e);
        expect(isAxisAligned(pts), shape).toBe(true);
        const end = pts[pts.length - 1]!;
        expect(end.x).toBe(30);
        expect(end.y).toBeGreaterThanOrEqual(200);
        expect(end.y).toBeLessThan(230);
      }
    });

    it('enters an ellipse on its outline, not on its bounding box', () => {
      const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'ellipse', 0, 200));
      const e = {
        ...bound('a', 'b'),
        waypoints: [
          { x: 20, y: 60 },
          { x: 20, y: 200 },
        ],
      };
      const end = edgePolyline(d, e).at(-1)!;
      // (x-50)²/50² + (y-230)²/30² = 1 at x = 20 → y = 230 - 24.
      expect(end.y).toBeCloseTo(206, 6);
    });

    it('handles horizontal entries (left-to-right layouts)', () => {
      const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'diamond', 300, 0));
      const e = {
        ...bound('a', 'b'),
        waypoints: [
          { x: 100, y: 20 },
          { x: 300, y: 20 },
        ],
      };
      const pts = edgePolyline(d, e);
      expect(isAxisAligned(pts)).toBe(true);
      expect(pts.at(-1)!.y).toBe(20);
      expect(pts.at(-1)!.x).toBeGreaterThan(300);
    });

    it('drops duplicate points where a waypoint is already on the outline', () => {
      const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200));
      const e = {
        ...bound('a', 'b'),
        waypoints: [
          { x: 50, y: 60 },
          { x: 50, y: 200 },
        ],
      };
      expect(edgePolyline(d, e)).toEqual([
        { x: 50, y: 60 },
        { x: 50, y: 200 },
      ]);
    });

    it('falls back to the center rule for a diagonal approach', () => {
      const d = withNodes(node('a', 'rectangle', 0, 0), node('b', 'rectangle', 300, 300));
      const e = { ...bound('a', 'b'), waypoints: [{ x: 200, y: 200 }] };
      const pts = edgePolyline(d, e);
      // Center (50, 30) toward (200, 200) leaves through the bottom side.
      expect(pts[0]!.y).toBe(60);
      expect(pts[0]!.x).toBeCloseTo(50 + (150 * 30) / 170, 6);
      expect(pts.at(-1)!.y).toBe(300);
      expect(pts.at(-1)!.x).toBeCloseTo(350 - (150 * 30) / 130, 6);
    });
  });
});
