import { describe, expect, it } from 'vitest';
import {
  animatedFrame,
  easeInOutCubic,
  lerpRect,
  startWaypoints,
  tweenDiagram,
  tweenProgress,
} from '../../src/render/tween';
import { diagram, edge, node } from '../layout/fixtures';

describe('easing and progress', () => {
  it('eases in and out, clamped to [0, 1]', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);
    expect(easeInOutCubic(0.1)).toBeLessThan(0.1); // slow start
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.9); // slow end
  });

  it('computes clamped linear progress', () => {
    expect(tweenProgress(100, 100, 400)).toBe(0);
    expect(tweenProgress(100, 300, 400)).toBe(0.5);
    expect(tweenProgress(100, 900, 400)).toBe(1);
    expect(tweenProgress(100, 50, 400)).toBe(0);
    expect(tweenProgress(0, 0, 0)).toBe(1);
  });

  it('interpolates rectangles', () => {
    expect(
      lerpRect(
        { x: 0, y: 0, width: 100, height: 50 },
        { x: 10, y: 20, width: 200, height: 70 },
        0.5,
      ),
    ).toEqual({ x: 5, y: 10, width: 150, height: 60 });
  });
});

describe('tweenDiagram', () => {
  const from = diagram(
    [node('a', 'rectangle', 0, 0, 100, 60), node('b', 'rectangle', 0, 200, 100, 60)],
    [edge('ab', 'a', 'b'), edge('free', null, null, { x: 0, y: 0 }, { x: 10, y: 0 })],
  );
  const to = {
    ...from,
    nodes: {
      a: { ...from.nodes.a!, bounds: { x: 100, y: 0, width: 160, height: 64 } },
      b: { ...from.nodes.b!, bounds: { x: 100, y: 200, width: 160, height: 64 } },
    },
    edges: {
      ...from.edges,
      ab: {
        ...from.edges.ab!,
        waypoints: [
          { x: 180, y: 64 },
          { x: 180, y: 200 },
        ],
      },
    },
  };

  it('returns the target itself at t = 1', () => {
    expect(tweenDiagram(from, to, 1)).toBe(to);
  });

  it('moves node bounds by id', () => {
    const mid = tweenDiagram(from, to, 0.5);
    expect(mid.nodes.a!.bounds).toEqual({ x: 50, y: 0, width: 130, height: 62 });
  });

  it('starts at the source geometry at t = 0', () => {
    const start = tweenDiagram(from, to, 0);
    expect(start.nodes.b!.bounds).toEqual(from.nodes.b!.bounds);
    // The straight edge (x = 50) bends into the 2-point target route.
    expect(start.edges.ab!.waypoints).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 200 },
    ]);
  });

  it('interpolates waypoints when the counts match', () => {
    const later = {
      ...to,
      edges: {
        ...to.edges,
        ab: {
          ...to.edges.ab!,
          waypoints: [
            { x: 200, y: 64 },
            { x: 200, y: 200 },
          ],
        },
      },
    };
    expect(tweenDiagram(to, later, 0.5).edges.ab!.waypoints).toEqual([
      { x: 190, y: 64 },
      { x: 190, y: 200 },
    ]);
    expect(startWaypoints(to, to.edges.ab!, 2)).toBe(to.edges.ab!.waypoints);
  });

  it('switches at once to a straight target and shows new elements in place', () => {
    const extra = node('c', 'ellipse', 500, 500);
    const target = {
      ...from,
      nodes: { ...from.nodes, c: extra },
    };
    const routed = { ...from, edges: to.edges };
    const mid = tweenDiagram(routed, target, 0.5);
    expect(mid.edges.ab!.waypoints).toEqual([]);
    expect(mid.nodes.c).toBe(extra);
    expect(mid.edges.free).toEqual(from.edges.free);
  });
});

describe('animatedFrame', () => {
  const a = diagram([node('a', 'rectangle', 0, 0, 100, 60)]);
  const b = diagram([node('a', 'rectangle', 200, 0, 100, 60)]);

  it('shows the present diagram when idle', () => {
    expect(animatedFrame(b, null, 0)).toBe(b);
  });

  it('tweens toward the present diagram', () => {
    const frame = animatedFrame(b, { from: a, to: b, start: 0 }, 225, 450);
    expect(frame.nodes.a!.bounds.x).toBe(100);
  });

  it('ignores a tween whose target is no longer the present (e.g. after undo)', () => {
    expect(animatedFrame(a, { from: a, to: b, start: 0 }, 100, 450)).toBe(a);
  });

  it('ends on the target', () => {
    expect(animatedFrame(b, { from: a, to: b, start: 0 }, 1000, 450)).toBe(b);
  });
});

describe('tweenDiagram edge labels', () => {
  it('moves a laid-out label from the old midpoint to its new position', () => {
    const from = diagram(
      [node('a', 'rectangle', 0, 0, 100, 50), node('b', 'rectangle', 0, 200, 100, 50)],
      [{ ...edge('e', 'a', 'b'), label: 'x' }],
    );
    const to = {
      ...from,
      edges: {
        e: {
          ...from.edges.e!,
          waypoints: [
            { x: 50, y: 50 },
            { x: 50, y: 200 },
          ],
          labelPos: { x: 50, y: 165 },
        },
      },
    };
    expect(tweenDiagram(from, to, 0.5).edges.e!.labelPos).toEqual({ x: 50, y: 145 });
  });
});
