import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { addFreeStroke, createPendingStroke, emptyDiagram, hasPending } from '../../src/model';
import type { Diagram } from '../../src/model';
import { HeuristicRecognizer } from '../../src/recognition';
import { formatPending } from '../../src/ui/formatPending';
import { handStroke } from '../recognition/handStroke';

type Pt = [number, number];
const recognizer = new HeuristicRecognizer();
let seed = 1;
const hand = (pts: Pt[]): Stroke => handStroke(`h${seed}`, pts, { seed: seed++ });
/** A small stroke (an arrowhead): a steadier hand, as wobble would swamp it. */
const small = (pts: Pt[]): Stroke => handStroke(`h${seed}`, pts, { seed: seed++, wobble: 1 });

/** A diagram whose pending strokes are `strokes`, in this drawing order. */
function sketch(strokes: Stroke[], base: Diagram = emptyDiagram()): Diagram {
  return strokes.reduce((d, s) => addFreeStroke(d, createPendingStroke(s.points)), base);
}

const rev = (pts: Pt[]): Pt[] => [...pts].reverse();
const arc = (cx: number, cy: number, rx: number, ry: number, from: number): Pt[] =>
  Array.from({ length: 13 }, (_, k) => {
    const a = from + (Math.PI * k) / 12;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
const box = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
  [x, y],
];

function format(strokes: Stroke[], base?: Diagram) {
  const r = formatPending(sketch(strokes, base), recognizer);
  return {
    ...r,
    nodes: Object.values(r.diagram.nodes),
    edges: Object.values(r.diagram.edges),
    free: Object.values(r.diagram.freeStrokes),
  };
}

describe('formatPending: multi-stroke shapes', () => {
  const top: Pt[] = [
    [100, 100],
    [300, 100],
    [300, 220],
  ];
  const bottom: Pt[] = [
    [300, 220],
    [100, 220],
    [100, 100],
  ];

  it.each([
    ['in order', [top, bottom]],
    ['second reversed', [top, rev(bottom)]],
    ['first reversed', [rev(top), bottom]],
    ['bottom first', [bottom, top]],
  ])('a rectangle from two L strokes (%s)', (_, parts) => {
    const r = format((parts as Pt[][]).map(hand));
    expect(r.nodes).toHaveLength(1);
    expect(r.nodes[0]).toMatchObject({ shape: 'rectangle' });
    expect(r.nodes[0]!.bounds.width).toBeGreaterThan(180);
    expect(r.edges).toHaveLength(0);
    expect(r.free).toHaveLength(0);
    expect(r.units).toHaveLength(1);
    expect(r.units[0]!.strokeIds).toHaveLength(2);
  });

  it('a rectangle from four lines in any order and direction', () => {
    const sides: Pt[][] = [
      [
        [300, 100],
        [300, 220],
      ],
      [
        [100, 100],
        [300, 100],
      ],
      [
        [100, 220],
        [100, 100],
      ],
      [
        [100, 220],
        [300, 220],
      ],
    ];
    const r = format(sides.map(hand));
    expect(r.nodes.map((n) => n.shape)).toEqual(['rectangle']);
    expect(r.edges).toHaveLength(0);
    expect(r.units[0]!.strokeIds).toHaveLength(4);
  });

  it('an ellipse from two arcs', () => {
    const r = format([hand(arc(500, 300, 90, 50, 0)), hand(rev(arc(500, 300, 90, 50, Math.PI)))]);
    expect(r.nodes.map((n) => n.shape)).toEqual(['ellipse']);
    expect(r.edges).toHaveLength(0);
  });

  it('a diamond from two V strokes', () => {
    const r = format([
      hand([
        [100, 400],
        [160, 350],
        [220, 400],
      ]),
      hand([
        [100, 400],
        [160, 450],
        [220, 400],
      ]),
    ]);
    expect(r.nodes.map((n) => n.shape)).toEqual(['diamond']);
    expect(r.edges).toHaveLength(0);
  });

  it('keeps two shapes drawn close together apart', () => {
    const r = format([
      hand(top),
      hand([
        [320, 100],
        [480, 100],
        [480, 220],
      ]),
      hand(bottom),
      hand([
        [480, 220],
        [320, 220],
        [320, 100],
      ]),
    ]);
    expect(r.nodes.map((n) => n.shape)).toEqual(['rectangle', 'rectangle']);
    const [a, b] = r.nodes.map((n) => n.bounds).sort((p, q) => p.x - q.x);
    expect(a!.x + a!.width).toBeLessThan(310);
    expect(b!.x).toBeGreaterThan(310);
  });

  it('does not merge two separate lines that meet at a corner', () => {
    const r = format([
      hand([
        [100, 100],
        [300, 100],
      ]),
      hand([
        [300, 100],
        [300, 300],
      ]),
    ]);
    expect(r.nodes).toHaveLength(0);
    expect(r.edges).toHaveLength(2);
  });
});

describe('formatPending: connectors and arrows', () => {
  it('joins a separate head to its line by distance, in any order', () => {
    const line = hand([
      [100, 500],
      [300, 500],
    ]);
    const head = small([
      [282, 486],
      [300, 500],
      [282, 514],
    ]);
    for (const strokes of [
      [line, head],
      [head, line],
    ]) {
      const r = format(strokes);
      expect(r.edges).toHaveLength(1);
      expect(r.edges[0]!.directed).toBe(true);
      expect(r.edges[0]!.target.point.x).toBeGreaterThan(290);
      expect(r.free).toHaveLength(0);
      expect(r.units).toHaveLength(1);
      expect(r.units[0]!.strokeIds).toHaveLength(2);
    }
  });

  it('binds a connector to shapes of the same batch, even if drawn first', () => {
    const r = format([
      hand([
        [205, 160],
        [395, 160],
      ]),
      hand(box(100, 100, 100, 120)),
      hand(box(400, 100, 100, 120)),
    ]);
    expect(r.nodes).toHaveLength(2);
    const [left, right] = [...r.nodes].sort((p, q) => p.bounds.x - q.bounds.x);
    expect(r.edges).toHaveLength(1);
    const ends = [r.edges[0]!.source.nodeId, r.edges[0]!.target.nodeId].sort();
    expect(ends).toEqual([left!.id, right!.id].sort());
  });

  it('formats a mixed scene into the expected graph', () => {
    const strokes = [
      hand(box(100, 100, 160, 80)), // A: one stroke
      // B: two L strokes
      hand([
        [100, 300],
        [260, 300],
        [260, 380],
      ]),
      hand([
        [260, 380],
        [100, 380],
        [100, 300],
      ]),
      // C: two arcs
      hand(arc(180, 540, 90, 45, 0)),
      hand(arc(180, 540, 90, 45, Math.PI)),
      // A → B: a one-stroke arrow
      hand([
        [180, 185],
        [180, 296],
        [170, 284],
        [180, 296],
        [190, 284],
      ]),
      // B → C: a line, then a separate head
      hand([
        [180, 385],
        [180, 492],
      ]),
      small([
        [168, 478],
        [180, 492],
        [192, 478],
      ]),
      // a scribble far away
      hand([
        [600, 100],
        [640, 160],
        [610, 130],
        [660, 120],
        [620, 190],
        [700, 150],
      ]),
    ];
    const r = format(strokes);
    const byY = [...r.nodes].sort((p, q) => p.bounds.y - q.bounds.y);
    expect(byY.map((n) => n.shape)).toEqual(['rectangle', 'rectangle', 'ellipse']);
    const [a, b, c] = byY.map((n) => n.id);
    const links = r.edges.map((e) => [e.source.nodeId, e.target.nodeId, e.directed]);
    expect(links).toEqual(
      expect.arrayContaining([
        [a, b, true],
        [b, c, true],
      ]),
    );
    expect(r.edges).toHaveLength(2);
    expect(r.free).toHaveLength(1);
    expect(r.free[0]!.pending).toBeUndefined();
    expect(hasPending(r.diagram)).toBe(false);
  });
});

describe('formatPending: bookkeeping', () => {
  it('returns the same diagram when nothing is pending', () => {
    const d = emptyDiagram();
    const r = formatPending(d, recognizer);
    expect(r.diagram).toBe(d);
    expect(r.units).toEqual([]);
  });

  it('keeps other free strokes and the pending colour', () => {
    const base = addFreeStroke(emptyDiagram(), {
      id: 'old',
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    });
    const d = sketch([hand(box(100, 100, 100, 80))], base);
    const id = Object.keys(d.freeStrokes)[1]!;
    const colored = {
      ...d,
      freeStrokes: {
        ...d.freeStrokes,
        [id]: { ...d.freeStrokes[id]!, style: { stroke: '#e8590c' } },
      },
    };
    const r = formatPending(colored, recognizer);
    expect(Object.keys(r.diagram.freeStrokes)).toEqual(['old']);
    expect(Object.values(r.diagram.nodes)[0]!.style).toEqual({ stroke: '#e8590c' });
  });
});
