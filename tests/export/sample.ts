import type { Diagram } from '../../src/model';
import { diagram, edge, node } from '../layout/fixtures';

/** A small diagram with every element kind, labels with XML specials, and a laid-out edge. */
export function sample(): Diagram {
  const d = diagram(
    [
      node('a', 'rectangle', 0, 0, 160, 64, 'Start <&> "go"'),
      node('b', 'ellipse', 0, 160, 144, 72, "It's\nfine"),
      node('c', 'diamond', 240, 160, 128, 96, 'ok?'),
    ],
    [
      { ...edge('e1', 'a', 'b'), label: 'yes & no' },
      {
        ...edge('e2', 'a', 'c'),
        directed: false,
        waypoints: [
          { x: 160, y: 32 },
          { x: 304, y: 32 },
          { x: 304, y: 160 },
        ],
        label: 'side',
        labelPos: { x: 232, y: 32 },
      },
      edge('e3', 'c', null, { x: 0, y: 0 }, { x: 500, y: 400 }),
    ],
  );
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
