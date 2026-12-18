/**
 * The two hand-drawn connectors from the bug report (dark theme screenshot):
 * a bent arrow and a "⊔"-shaped arrow between ellipses. Both stayed free strokes;
 * each must become one directed edge, port to port.
 */
import { describe, expect, it } from 'vitest';
import { addNode, emptyDiagram } from '../../src/model';
import type { Diagram } from '../../src/model';
import { HeuristicRecognizer } from '../../src/recognition';
import { commitStroke, initialCommitState } from '../../src/ui/commitStroke';
import { handStroke } from '../recognition/handStroke';

const scene = (): Diagram =>
  [
    { id: 'left', shape: 'ellipse', bounds: { x: 72, y: 553, width: 250, height: 365 } },
    { id: 'cyl', shape: 'cylinder', bounds: { x: 207, y: 93, width: 168, height: 405 } },
    { id: 'big', shape: 'ellipse', bounds: { x: 836, y: 196, width: 770, height: 592 } },
  ].reduce(
    (d, n) => addNode(d, { ...n, shape: n.shape as 'ellipse' | 'cylinder', label: '' }),
    emptyDiagram(),
  );

const recognizer = new HeuristicRecognizer();

function commit(points: ReadonlyArray<readonly [number, number]>, seed: number) {
  const stroke = handStroke(`s${seed}`, points, { seed });
  const recognition = recognizer.recognize(stroke);
  const r = commitStroke(scene(), initialCommitState, stroke, recognition);
  return { r, recognition };
}

// Case 1: right side of the left ellipse → W side of the big ellipse, one ~40° bend.
const case1: Array<[number, number]> = [
  [323, 742],
  [360, 747],
  [470, 755],
  [640, 775],
  [760, 600],
  [805, 522],
  [830, 492], // tip
  [776, 506], // barb
  [829, 495], // back to the tip
  [824, 557], // second barb, below the tip
];
// Same, with the second barb drawn as a short tail.
const case1ShortTail: Array<[number, number]> = [...case1.slice(0, -1), [826, 520]];

// Case 2: bottom of the left ellipse → down, right, up → S side of the big ellipse.
const case2: Array<[number, number]> = [
  [206, 920],
  [243, 1140],
  [257, 1225],
  [600, 1225],
  [915, 1252],
  [1300, 1235],
  [1265, 1150],
  [1263, 900],
  [1268, 792], // tip
  [1244, 812],
  [1267, 795],
  [1308, 840],
];

describe('screenshot connectors', () => {
  for (const [name, pts, targetPort] of [
    ['case 1: bent arrow', case1, 'W'],
    ['case 1: bent arrow, second barb a short tail', case1ShortTail, 'W'],
    ['case 2: U-shaped arrow', case2, 'S'],
  ] as const) {
    for (const seed of [1, 2, 3, 4, 5]) {
      it(`${name} (seed ${seed}) becomes one directed edge left → big`, () => {
        const { r, recognition } = commit(pts, seed);
        expect(recognition.kind, JSON.stringify(recognition)).not.toBe('unknown');
        expect(r.created.type).toBe('edge');
        expect(Object.keys(r.diagram.freeStrokes)).toHaveLength(0);
        const edges = Object.values(r.diagram.edges);
        expect(edges).toHaveLength(1);
        const e = edges[0]!;
        expect(e.directed).toBe(true);
        expect(e.source.nodeId).toBe('left');
        expect(e.target.nodeId).toBe('big');
        expect(e.target.port).toBe(targetPort);
        expect(e.source.port).toBe(name.startsWith('case 1') ? 'E' : 'S');
      });
    }
  }

  it('case 2 reversed (head drawn first at the start) is the same edge', () => {
    // Head first: barb, tip, barb, back to the tip, then the shaft back to the left ellipse.
    const rev: Array<[number, number]> = [
      [1244, 812],
      [1268, 792],
      [1308, 840],
      [1267, 795],
      ...case2.slice(0, 8).reverse(),
    ];
    const { r } = commit(rev, 11);
    const e = Object.values(r.diagram.edges)[0];
    expect(e).toBeDefined();
    expect(e!.directed).toBe(true);
    expect(e!.source.nodeId).toBe('left');
    expect(e!.target).toMatchObject({ nodeId: 'big', port: 'S' });
  });
});
