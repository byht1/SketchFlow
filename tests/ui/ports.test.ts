import { describe, expect, it } from 'vitest';
import { createHistory, emptySelection, push, undo } from '../../src/model';
import type { Diagram, ElementIds } from '../../src/model';
import { reconnectEnd } from '../../src/model/binding';
import { portPoint } from '../../src/model/ports';
import { PORT_HINT_REACH, portHints, snapAt } from '../../src/render/portHints';
import { edgePolyline } from '../../src/render/edgeGeometry';
import {
  arrowEdge,
  classifyToolPress,
  cursorFor,
  edgeEndAt,
  endHandlesEdge,
} from '../../src/ui/toolGestures';
import { gesturePortSnap, gestureResult, gestureView } from '../../src/ui/toolPreview';
import { diagram, edge, node } from '../layout/fixtures';

const sel = (ids: Partial<ElementIds>): ElementIds => ({ ...emptySelection, ...ids });

/** a (0,0 100×60), b (300,0 100×60), c (0,300 100×60); edge e: a.E → b.W. */
function sample(): Diagram {
  const e = edge('e', 'a', 'b');
  return diagram(
    [
      node('a', 'rectangle', 0, 0, 100, 60),
      node('b', 'rectangle', 300, 0, 100, 60),
      node('c', 'rectangle', 0, 300, 100, 60),
    ],
    [{ ...e, source: { ...e.source, port: 'E' }, target: { ...e.target, port: 'W' } }],
  );
}

describe('Arrow tool and ports', () => {
  it('snaps both ends and locks a port drawn onto its dot', () => {
    const d = sample();
    const e = arrowEdge(d, { x: 50, y: 62 }, { x: 52, y: 298 }, true);
    expect(e.source).toMatchObject({ nodeId: 'a', port: 'S', portLocked: true });
    expect(e.target).toMatchObject({ nodeId: 'c', port: 'N', portLocked: true });
  });

  it('auto-picks (does not lock) a port when the end is not on a dot', () => {
    const d = sample();
    const e = arrowEdge(d, { x: 30, y: 40 }, { x: 70, y: 320 }, true);
    expect(e.source).toMatchObject({ nodeId: 'a', port: 'S' });
    expect(e.source.portLocked).toBeUndefined();
    expect(e.target).toMatchObject({ nodeId: 'c', port: 'N' });
    expect(e.target.portLocked).toBeUndefined();
  });
});

describe('edge end handles (Select tool)', () => {
  it('shows end handles only for a single selected edge', () => {
    const d = sample();
    expect(endHandlesEdge(d, sel({ edgeIds: ['e'] }))).toBe('e');
    expect(endHandlesEdge(d, sel({ edgeIds: ['e'], nodeIds: ['a'] }))).toBeNull();
    expect(endHandlesEdge(d, emptySelection)).toBeNull();
  });

  it('a press on an end handle starts an edge-end drag', () => {
    const d = sample();
    const s = sel({ edgeIds: ['e'] });
    expect(edgeEndAt(d, s, { x: 102, y: 31 })).toEqual({ edgeId: 'e', end: 'source' });
    expect(edgeEndAt(d, s, { x: 298, y: 30 })).toEqual({ edgeId: 'e', end: 'target' });
    expect(edgeEndAt(d, s, { x: 200, y: 30 })).toBeNull();
    const press = classifyToolPress(d, { kind: 'select' }, s, { x: 300, y: 30 });
    expect(press).toEqual({ kind: 'edge-end', edgeId: 'e', end: 'target' });
    expect(cursorFor(press)).toBe('move');
    // Without the edge selected the same press just hits the node.
    expect(classifyToolPress(d, { kind: 'select' }, emptySelection, { x: 300, y: 30 }).kind).toBe(
      'move',
    );
  });

  it('re-ports an end on the same node (locked), dropping the layout route', () => {
    const d0 = sample();
    const d = {
      ...d0,
      edges: {
        e: { ...d0.edges.e!, waypoints: [{ x: 100, y: 30 }], labelPos: { x: 1, y: 1 } },
      },
    };
    const g = {
      kind: 'edge-end' as const,
      edgeId: 'e',
      end: 'target' as const,
      to: { x: 352, y: 66 },
    };
    const view = gestureView(d, g);
    expect(view.edges.e!.target).toMatchObject({ nodeId: 'b', port: 'S', portLocked: true });
    const r = gestureResult(d, g);
    expect(r.created).toBe(false);
    const e = r.diagram.edges.e!;
    expect(e.target).toMatchObject({ nodeId: 'b', port: 'S', portLocked: true });
    expect(e.source).toEqual(d.edges.e!.source);
    expect(e.waypoints).toEqual([]);
    expect(e.labelPos).toBeUndefined();
    expect(edgePolyline(r.diagram, e).at(-1)).toEqual(portPoint(r.diagram.nodes.b!, 'S'));
    // Port dots: b's four ports, S highlighted.
    const placing = gesturePortSnap(view, g)!;
    expect(placing.snap).toEqual({ nodeId: 'b', port: 'S' });
    const hints = portHints(view, placing.pointer, placing.snap);
    expect(hints.filter((h) => h.nodeId === 'b')).toHaveLength(4);
    expect(hints.filter((h) => h.active)).toEqual([
      { nodeId: 'b', port: 'S', at: { x: 350, y: 60 }, active: true },
    ]);
  });

  it('moves an end to another node', () => {
    const d = sample();
    const r = reconnectEnd(d, 'e', 'target', { x: 45, y: 290 });
    expect(r.edges.e!.target).toMatchObject({ nodeId: 'c', port: 'N', portLocked: true });
  });

  it('never re-connects an end to the node of the other end', () => {
    const d = sample();
    const r = reconnectEnd(d, 'e', 'target', { x: 50, y: 65 });
    expect(r.edges.e!.target.nodeId).not.toBe('a');
  });

  it('unbinds an end dropped in empty space', () => {
    const d = sample();
    const r = reconnectEnd(d, 'e', 'target', { x: 600, y: 500 });
    expect(r.edges.e!.target).toEqual({ nodeId: null, point: { x: 600, y: 500 } });
    expect(edgePolyline(r, r.edges.e!)).toEqual([
      { x: 100, y: 30 },
      { x: 600, y: 500 },
    ]);
  });

  it('is one history entry that undo reverts', () => {
    const d = sample();
    const h1 = push(
      createHistory(d),
      gestureResult(d, {
        kind: 'edge-end',
        edgeId: 'e',
        end: 'source',
        to: { x: 50, y: 64 },
      }).diagram,
    );
    expect(h1.present.edges.e!.source).toMatchObject({ nodeId: 'a', port: 'S' });
    expect(undo(h1).present).toBe(d);
  });

  it('a drop that changes nothing is a no-op', () => {
    const d0 = sample();
    const e = d0.edges.e!;
    const d = { ...d0, edges: { e: { ...e, target: { ...e.target, portLocked: true } } } };
    expect(reconnectEnd(d, 'e', 'target', { x: 301, y: 29 })).toBe(d);
    expect(reconnectEnd(d, 'missing', 'target', { x: 0, y: 0 })).toBe(d);
  });
});

describe('port hints', () => {
  it('shows the ports of nodes within reach of the pointer', () => {
    const d = sample();
    expect(portHints(d, null, null)).toEqual([]);
    const near = portHints(d, { x: 50, y: 60 + PORT_HINT_REACH - 1 }, null);
    expect(new Set(near.map((h) => h.nodeId))).toEqual(new Set(['a']));
    expect(near.every((h) => !h.active)).toBe(true);
    expect(portHints(d, { x: 200, y: 200 }, null)).toEqual([]);
  });

  it('snaps the pointer to a node port, excluding the start node', () => {
    const d = sample();
    expect(snapAt(d, { x: 395, y: 30 }, null)).toEqual({ nodeId: 'b', port: 'E' });
    // Inside b, coming from a: the port facing a.
    expect(snapAt(d, { x: 395, y: 30 }, { x: 50, y: 30 })).toEqual({ nodeId: 'b', port: 'W' });
    expect(snapAt(d, { x: 50, y: 30 }, null, 'a')).toBeNull();
  });

  it('highlights the Arrow tool target port', () => {
    const d = sample();
    const g = {
      kind: 'arrow' as const,
      from: { x: 50, y: 30 },
      to: { x: 49, y: 296 },
      directed: true,
    };
    const placing = gesturePortSnap(gestureView(d, g), g)!;
    expect(placing.snap).toEqual({ nodeId: 'c', port: 'N' });
    expect(gesturePortSnap(d, null)).toBeNull();
  });
});
