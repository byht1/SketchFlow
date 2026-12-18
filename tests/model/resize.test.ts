import { describe, expect, it } from 'vitest';
import {
  MIN_NODE_SIZE,
  handlePosition,
  portPoint,
  resizeBounds,
  setNodeBounds,
} from '../../src/model';
import { edgePolyline } from '../../src/render/edgeGeometry';
import { diagram, edge, node } from '../layout/fixtures';

const b = { x: 100, y: 100, width: 200, height: 100 };

describe('resize handles', () => {
  it('places the eight handles on corners and side midpoints', () => {
    expect(handlePosition(b, 'nw')).toEqual({ x: 100, y: 100 });
    expect(handlePosition(b, 'n')).toEqual({ x: 200, y: 100 });
    expect(handlePosition(b, 'e')).toEqual({ x: 300, y: 150 });
    expect(handlePosition(b, 'se')).toEqual({ x: 300, y: 200 });
    expect(handlePosition(b, 'sw')).toEqual({ x: 100, y: 200 });
  });
});

describe('resizeBounds', () => {
  it('moves only the dragged sides', () => {
    expect(resizeBounds(b, 'e', 30, 99)).toEqual({ x: 100, y: 100, width: 230, height: 100 });
    expect(resizeBounds(b, 'n', 99, -20)).toEqual({ x: 100, y: 80, width: 200, height: 120 });
    expect(resizeBounds(b, 'nw', 10, 10)).toEqual({ x: 110, y: 110, width: 190, height: 90 });
    expect(resizeBounds(b, 'se', -50, 20)).toEqual({ x: 100, y: 100, width: 150, height: 120 });
  });

  it('keeps a minimum size and never flips', () => {
    expect(resizeBounds(b, 'e', -500, 0)).toEqual({
      x: 100,
      y: 100,
      width: MIN_NODE_SIZE,
      height: 100,
    });
    expect(resizeBounds(b, 'nw', 500, 500)).toEqual({
      x: 300 - MIN_NODE_SIZE,
      y: 200 - MIN_NODE_SIZE,
      width: MIN_NODE_SIZE,
      height: MIN_NODE_SIZE,
    });
  });

  it('Shift keeps the aspect ratio', () => {
    // Corner: the larger relative change wins, anchored at the opposite corner.
    expect(resizeBounds(b, 'se', 100, 10, true)).toEqual({
      x: 100,
      y: 100,
      width: 300,
      height: 150,
    });
    expect(resizeBounds(b, 'nw', -100, 0, true)).toEqual({ x: 0, y: 50, width: 300, height: 150 });
    // Side: the other dimension scales around the center.
    expect(resizeBounds(b, 'e', 200, 0, true)).toEqual({ x: 100, y: 50, width: 400, height: 200 });
    expect(resizeBounds(b, 's', 0, -50, true)).toEqual({ x: 150, y: 100, width: 100, height: 50 });
    // Minimum size applies to both sides.
    const tiny = resizeBounds(b, 'se', -1000, -1000, true);
    expect(tiny.height).toBe(MIN_NODE_SIZE);
    expect(tiny.width).toBe(2 * MIN_NODE_SIZE);
  });
});

describe('setNodeBounds', () => {
  it('resizes the node and drops the layout route of its edges', () => {
    const d = diagram(
      [node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200)],
      [{ ...edge('e', 'a', 'b'), waypoints: [{ x: 5, y: 5 }], labelPos: { x: 1, y: 1 } }],
    );
    const r = setNodeBounds(d, 'a', { x: 0, y: 0, width: 50, height: 40 });
    expect(r.nodes.a!.bounds).toEqual({ x: 0, y: 0, width: 50, height: 40 });
    expect(r.edges.e!.waypoints).toEqual([]);
    expect(r.edges.e!.labelPos).toBeUndefined();
    expect(d.edges.e!.waypoints).toHaveLength(1);
    expect(setNodeBounds(d, 'a', { ...d.nodes.a!.bounds })).toBe(d);
    expect(setNodeBounds(d, 'zz', { x: 0, y: 0, width: 1, height: 1 })).toBe(d);
  });

  it('keeps bound edges on the same ports', () => {
    const base = edge('e', 'a', 'b');
    const d = diagram(
      [node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200)],
      [
        {
          ...base,
          source: { ...base.source, port: 'E' },
          target: { ...base.target, port: 'N', portLocked: true },
        },
      ],
    );
    const r = setNodeBounds(d, 'a', { x: 0, y: 0, width: 200, height: 100 });
    expect(r.edges.e!.source).toMatchObject({ nodeId: 'a', port: 'E' });
    expect(r.edges.e!.target).toMatchObject({ nodeId: 'b', port: 'N', portLocked: true });
    const pts = edgePolyline(r, r.edges.e!);
    expect(pts[0]).toEqual({ x: 200, y: 50 });
    expect(pts.at(-1)).toEqual(portPoint(r.nodes.b!, 'N'));
  });
});
