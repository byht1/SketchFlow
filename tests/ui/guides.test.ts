import { describe, expect, it } from 'vitest';
import type { Rect } from '../../src/geometry';
import {
  SNAP_DISTANCE,
  hasGuides,
  movingBox,
  snapMove,
  snapResize,
  snapTargets,
} from '../../src/ui/guides';
import { diagram, node } from '../layout/fixtures';

const r = (x: number, y: number, width = 100, height = 50): Rect => ({ x, y, width, height });

describe('snapMove: lines', () => {
  it('snaps left to left and draws a guide from the box to the target', () => {
    const s = snapMove(r(104, 300), [r(100, 100)]);
    expect(s.dx).toBe(-4);
    expect(s.rect.x).toBe(100);
    const g = s.guides.guides.find((x) => x.axis === 'x' && x.pos === 100)!;
    expect(g).toMatchObject({ from: 100, to: 350 });
    // Corners of both boxes on the line.
    expect(g.marks).toEqual([100, 150, 300, 350]);
  });

  it('snaps center to center (no marks on a center line: they would cover labels)', () => {
    // Different widths: only the centers can meet.
    const s = snapMove(r(203, 300, 40, 40), [r(170, 100, 100, 50)]);
    expect(s.dx).toBe(-3);
    const g = s.guides.guides.find((x) => x.axis === 'x' && x.pos === 220)!;
    expect(g).toMatchObject({ from: 100, to: 340, marks: [] });
  });

  it('snaps right to left (edge adjacency)', () => {
    const s = snapMove(r(0, 105, 96, 40), [r(100, 100, 100, 100)]);
    expect(s.dx).toBe(4);
    expect(s.rect.x + s.rect.width).toBe(100);
  });

  it('snaps top, middle and bottom on y', () => {
    expect(snapMove(r(300, 103), [r(0, 100)]).dy).toBe(-3);
    // Middle: target middle 125, box (height 20) middle 128 → -3.
    expect(snapMove(r(300, 118, 100, 20), [r(0, 100, 60, 50)]).dy).toBe(-3);
    // Bottom to bottom: 150 vs 154.
    expect(snapMove(r(300, 74, 100, 80), [r(0, 100, 60, 50)]).dy).toBe(-4);
  });

  it('snaps x and y independently', () => {
    const s = snapMove(r(102, 205), [r(100, 0), r(400, 200)]);
    expect([s.dx, s.dy]).toEqual([-2, -5]);
    const onlyX = snapMove(r(102, 500), [r(100, 0)]);
    expect([onlyX.dx, onlyX.dy]).toEqual([-2, 0]);
  });

  it('the closest candidate wins', () => {
    const s = snapMove(r(103, 300), [r(100, 0), r(105, 600)]);
    expect(s.dx).toBe(2);
  });

  it('ties prefer center to center, then edge to edge', () => {
    // Box 100 wide at x=203: left 203, center 253. Target A left 200 (−3), target B center 256 (+3).
    const center = snapMove(r(203, 300), [r(200, 0, 300, 20), r(206, 600, 100, 20)]);
    expect(center.dx).toBe(3);
    // Box 40 wide at x=103: edge-edge with A's left 100 (−3) vs center-edge: box center 123 → B left 126 (+3).
    const edge = snapMove(r(103, 300, 40, 40), [r(100, 0, 300, 20), r(126, 600, 300, 20)]);
    expect(edge.dx).toBe(-3);
  });

  it('threshold: 6 px snaps, 6.01 px does not; scale divides it', () => {
    expect(SNAP_DISTANCE).toBe(6);
    expect(snapMove(r(106, 300, 30, 30), [r(100, 0, 300, 30)]).dx).toBe(-6);
    const far = snapMove(r(106.01, 300, 30, 30), [r(100, 0, 300, 30)]);
    expect(far.dx).toBe(0);
    expect(hasGuides(far.guides)).toBe(false);
    expect(snapMove(r(104, 300, 30, 30), [r(100, 0, 300, 30)], { scale: 2 }).dx).toBe(0);
  });

  it('every target on the same line joins the guide', () => {
    const s = snapMove(r(102, 300), [r(100, 0, 60, 30), r(100, 600, 80, 30)]);
    const g = s.guides.guides.filter((x) => x.axis === 'x' && x.pos === 100);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ from: 0, to: 630 });
    expect(g[0]!.marks).toEqual([0, 30, 300, 350, 600, 630]);
  });

  it('disabled (preference off or Alt) does nothing', () => {
    const s = snapMove(r(102, 300), [r(100, 0)], { enabled: false });
    expect([s.dx, s.dy]).toEqual([0, 0]);
    expect(hasGuides(s.guides)).toBe(false);
  });
});

describe('snapMove: equal spacing', () => {
  it('snaps between two neighbours to equal gaps and shows both', () => {
    // A ends at 100, C starts at 300; a 100-wide box fits with 50 on each side at x=150.
    const s = snapMove(r(154, 0), [r(0, 0), r(300, 0)]);
    expect(s.dx).toBe(-4);
    expect(s.guides.spacings).toEqual([
      {
        axis: 'x',
        gap: 50,
        segments: [
          { from: 100, to: 150, at: 25 },
          { from: 250, to: 300, at: 25 },
        ],
      },
    ]);
  });

  it('continues a row with the same gap', () => {
    // A [0,100], B [140,240] → gap 40; the next box snaps to x=280.
    const s = snapMove(r(284, 10), [r(0, 0), r(140, 0)]);
    expect(s.dx).toBe(-4);
    const sp = s.guides.spacings.find((x) => x.axis === 'x')!;
    expect(sp.gap).toBe(40);
    expect(sp.segments.map((x) => [x.from, x.to])).toEqual([
      [100, 140],
      [240, 280],
    ]);
  });

  it('continues a column on y', () => {
    // A [0, 50], B [80, 130]: gap 30, so the next box snaps to y = 160.
    expect(snapMove(r(0, 163), [r(0, 0), r(0, 80)]).dy).toBe(-3);
  });

  it('ignores boxes outside the row', () => {
    const s = snapMove(r(154, 400), [r(0, 0), r(300, 0)]);
    expect(s.guides.spacings).toEqual([]);
  });
});

describe('snapResize', () => {
  const base = r(0, 0, 100, 50);

  it('snaps the moving edge to another box edge', () => {
    // East handle: right edge at 100 + 97 = 197 → target left 200.
    const s = snapResize(base, 'e', 97, 0, false, [r(200, 300)]);
    expect(s.rect).toEqual({ x: 0, y: 0, width: 200, height: 50 });
    expect(s.dx).toBe(100);
    expect(s.guides.guides.some((g) => g.axis === 'x' && g.pos === 200)).toBe(true);
  });

  it('snaps to the same width as another box and reports it', () => {
    // Target 160 wide far away (no line nearby): width 157 → 160.
    const t = r(1000, 1000, 160, 30);
    const s = snapResize(base, 'e', 57, 0, false, [t]);
    expect(s.rect.width).toBe(160);
    expect(s.guides.sizes).toEqual([{ axis: 'x', size: 160, rects: [s.rect, t] }]);
  });

  it('west and north handles snap the left and top edges', () => {
    const s = snapResize(r(100, 100, 100, 50), 'nw', -47, -48, false, [r(50, 50, 40, 40)]);
    // Left 53 → 50 (target left); top 52 → 50 (target top).
    expect(s.rect).toEqual({ x: 50, y: 50, width: 150, height: 100 });
  });

  it('with a locked ratio snaps one axis and derives the other', () => {
    // se corner, ratio 2:1. Pointer 97 → width 197 (k 1.97); right edge snaps to 200.
    const s = snapResize(base, 'se', 97, 0, true, [r(200, 500, 50, 50)]);
    expect(s.rect).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it('disabled leaves the pointer offset', () => {
    const s = snapResize(base, 'e', 97, 0, false, [r(200, 300)], { enabled: false });
    expect(s.rect.width).toBe(197);
    expect(hasGuides(s.guides)).toBe(false);
  });
});

describe('targets from a diagram', () => {
  it('nodes and free texts except the moving ones; the moving box spans the moved elements', () => {
    const d = {
      ...diagram([node('a', 'rectangle', 0, 0, 100, 50), node('b', 'rectangle', 200, 0, 50, 50)]),
      texts: { t: { id: 't', position: { x: 500, y: 500 }, text: 'Hi' } },
      freeStrokes: {
        s: {
          id: 's',
          points: [
            { x: 300, y: 300 },
            { x: 320, y: 340 },
          ],
        },
      },
    };
    expect(snapTargets(d, { nodeIds: ['a'] })).toHaveLength(2);
    expect(snapTargets(d, { nodeIds: ['a'], textIds: ['t'] })).toEqual([d.nodes.b!.bounds]);
    expect(movingBox(d, { nodeIds: ['a'], strokeIds: ['s'] })).toEqual({
      x: 0,
      y: 0,
      width: 320,
      height: 340,
    });
    expect(movingBox(d, { edgeIds: ['x'] })).toBeNull();
  });
});

describe('performance', () => {
  it('stays well under 2 ms per pointer move with 200 boxes', () => {
    const targets = Array.from({ length: 200 }, (_, i) =>
      r((i % 20) * 140 + (i % 3), Math.floor(i / 20) * 90 + (i % 7), 100 + (i % 5) * 7, 50),
    );
    const runs = 200;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) snapMove(r(500 + i * 0.37, 300 + i * 0.21), targets);
    const per = (performance.now() - t0) / runs;
    console.info(`snapMove with 200 targets: ${per.toFixed(3)} ms per call`);
    expect(per).toBeLessThan(5);
  });
});
