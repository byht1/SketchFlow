import { describe, expect, it } from 'vitest';
import { emptySelection } from '../../src/model';
import type { Diagram, ElementIds } from '../../src/model';
import { gestureGhost, gestureGuides, gestureResult, snapGesture } from '../../src/ui/toolPreview';
import type { Gesture } from '../../src/ui/toolPreview';
import { diagram, node } from '../layout/fixtures';

const sel = (ids: Partial<ElementIds>): ElementIds => ({ ...emptySelection, ...ids });

// a: (0, 0) 100 × 50; b: (300, 200) 100 × 50.
const sample = (): Diagram =>
  diagram([node('a', 'rectangle', 0, 0, 100, 50), node('b', 'rectangle', 300, 200, 100, 50)]);

describe('snapGesture', () => {
  it('move: the moved box snaps to the others and the commit uses the snapped offset', () => {
    const d = sample();
    const raw: Gesture = { kind: 'move', targets: sel({ nodeIds: ['b'] }), dx: -296, dy: 0 };
    const g = snapGesture(d, raw, {});
    expect(g).toMatchObject({ dx: -300, dy: 0 });
    expect(gestureGuides(g)?.guides.length).toBeGreaterThan(0);
    expect(gestureResult(d, g).diagram.nodes.b!.bounds.x).toBe(0);
  });

  it('disabled: the raw gesture, no guides', () => {
    const d = sample();
    const raw: Gesture = { kind: 'move', targets: sel({ nodeIds: ['b'] }), dx: -296, dy: 0 };
    const g = snapGesture(d, raw, { enabled: false });
    expect(g).toMatchObject({ dx: -296 });
    expect(gestureGuides(g)).toBeNull();
  });

  it('resize: the moving edge snaps, Shift keeps the ratio', () => {
    const d = sample();
    const g = snapGesture(
      d,
      { kind: 'resize', nodeId: 'b', handle: 'w', dx: -197, dy: 0, keepAspect: false },
      {},
    );
    // Left edge 103 → 100 (a's right edge).
    expect(gestureResult(d, g).diagram.nodes.b!.bounds).toEqual({
      x: 100,
      y: 200,
      width: 300,
      height: 50,
    });
  });

  it('place by drag: the corner under the pointer snaps like a handle', () => {
    const d = sample();
    const g = snapGesture(
      d,
      { kind: 'place', shape: 'rectangle', start: { x: 500, y: 0 }, end: { x: 597, y: 52 } },
      {},
    );
    expect(gestureGhost(g)!.bounds).toEqual({ x: 500, y: 0, width: 100, height: 50 });
  });

  it('place by click and library drop: the standard-size shape snaps as a whole', () => {
    const d = sample();
    const click = snapGesture(
      d,
      { kind: 'place', shape: 'rectangle', start: { x: 52, y: 400 }, end: { x: 52, y: 400 } },
      {},
    );
    // Centered on x = 52 → snaps to a's center 50.
    expect(gestureGhost(click)!.bounds.x + gestureGhost(click)!.bounds.width / 2).toBe(50);
    const drop = snapGesture(
      d,
      { kind: 'drop', shape: 'rectangle', center: { x: 47, y: 400 } },
      {},
    );
    expect(drop).toMatchObject({ center: { x: 50, y: 400 } });
    const off = snapGesture(d, { kind: 'drop', shape: 'rectangle', center: null }, {});
    expect(gestureGhost(off)).toBeNull();
  });
});
