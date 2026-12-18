import type { Diagram, DiagramEdge, Port } from '../../src/model';
import { diagram, edge, node } from '../layout/fixtures';

/** `e` with ports on its bound ends. */
const ported = (e: DiagramEdge, source: Port, target?: Port): DiagramEdge => ({
  ...e,
  source: { ...e.source, port: source },
  target: target ? { ...e.target, port: target } : e.target,
});

/**
 * A small diagram with every element kind, labels with XML specials, a laid-out
 * edge (from a's E port to c's N port) and a locked port.
 */
export function sample(): Diagram {
  const d = diagram(
    [
      node('a', 'rectangle', 0, 0, 160, 64, 'Start <&> "go"'),
      node('b', 'ellipse', 0, 160, 144, 72, "It's\nfine"),
      node('c', 'diamond', 240, 160, 128, 96, 'ok?'),
    ],
    [
      { ...ported(edge('e1', 'a', 'b'), 'S', 'N'), label: 'yes & no' },
      {
        ...ported(edge('e2', 'a', 'c'), 'E', 'N'),
        directed: false,
        waypoints: [
          { x: 160, y: 32 },
          { x: 304, y: 32 },
          { x: 304, y: 160 },
        ],
        label: 'side',
        labelPos: { x: 232, y: 32 },
      },
      ported(edge('e3', 'c', null, { x: 0, y: 0 }, { x: 500, y: 400 }), 'E'),
    ],
  );
  d.edges.e1!.target.portLocked = true;
  d.freeStrokes.f1 = {
    id: 'f1',
    points: [
      { x: -40, y: 300 },
      { x: -20, y: 320 },
      { x: 0, y: 310 },
    ],
  };
  return d;
}
