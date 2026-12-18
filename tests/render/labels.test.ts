import { describe, expect, it } from 'vitest';
import { pointAtHalfLength } from '../../src/geometry';
import { edgeLabelBox, edgeLabelCenter, nodeLabelLayout } from '../../src/render/labels';
import { diagram, edge, node } from '../layout/fixtures';

describe('pointAtHalfLength', () => {
  it('finds the middle by length, not by point count', () => {
    expect(
      pointAtHalfLength([
        { x: 0, y: 0 },
        { x: 0, y: 10 },
        { x: 30, y: 10 },
      ]),
    ).toEqual({ x: 10, y: 10 });
    expect(pointAtHalfLength([])).toEqual({ x: 0, y: 0 });
    expect(pointAtHalfLength([{ x: 3, y: 4 }])).toEqual({ x: 3, y: 4 });
  });
});

describe('nodeLabelLayout', () => {
  it('returns null without a label', () => {
    expect(nodeLabelLayout(node('a', 'rectangle', 0, 0, 160, 64))).toBeNull();
  });

  it('centers one line in the node', () => {
    const l = nodeLabelLayout(node('a', 'rectangle', 0, 0, 160, 64, 'Start'))!;
    expect(l.lines).toEqual(['Start']);
    expect(l.x).toBe(80);
    expect(l.firstY).toBe(32);
  });

  it('wraps and clips with an ellipsis', () => {
    const l = nodeLabelLayout(node('a', 'rectangle', 0, 0, 160, 64, 'word '.repeat(40)))!;
    expect(l.lines).toHaveLength(2);
    expect(l.lines[1]!.endsWith('…')).toBe(true);
    expect(l.firstY).toBe(32 - 9);
  });
});

describe('edge labels', () => {
  const d = diagram(
    [node('a', 'rectangle', 0, 0, 100, 50), node('b', 'rectangle', 0, 200, 100, 50)],
    [{ ...edge('e', 'a', 'b'), label: 'yes' }],
  );

  it('sits at the polyline midpoint without a layout position', () => {
    expect(edgeLabelCenter(d, d.edges.e!)).toEqual({ x: 50, y: 125 });
    const box = edgeLabelBox(d, d.edges.e!)!;
    expect(box.height).toBe(20);
    expect(box.x + box.width / 2).toBeCloseTo(50);
  });

  it('uses the layout position while the route exists', () => {
    const e = {
      ...d.edges.e!,
      waypoints: [
        { x: 50, y: 50 },
        { x: 50, y: 200 },
      ],
      labelPos: { x: 60, y: 120 },
    };
    expect(edgeLabelCenter(d, e)).toEqual({ x: 60, y: 120 });
    expect(edgeLabelCenter(d, { ...e, waypoints: [] })).toEqual({ x: 50, y: 125 });
  });

  it('has no box without a label', () => {
    expect(edgeLabelBox(d, { ...d.edges.e!, label: ' ' })).toBeNull();
  });
});
