import { describe, expect, it } from 'vitest';
import { distance } from '../../src/geometry';
import { HeuristicRecognizer, labelOf, shaftOk, shaftShape } from '../../src/recognition';
import { handStroke } from './handStroke';

const recognizer = new HeuristicRecognizer();

// An elbow: right 300, down 200; tip at (400, 300).
const elbow: Array<[number, number]> = [
  [100, 100],
  [400, 100],
  [400, 300],
];
const headAtEnd: Array<[number, number]> = [
  [385, 272],
  [401, 299],
  [416, 271],
];

describe('connector recognition (bent shafts)', () => {
  it('reads an elbow with a head at the end as a path with its tip at `to`', () => {
    const r = recognizer.recognize(handStroke('e1', [...elbow, ...headAtEnd]));
    expect(r.kind).toBe('path');
    if (r.kind !== 'path') return;
    expect(r.barbs).toBe(2);
    expect(distance(r.to, { x: 400, y: 300 })).toBeLessThan(10);
    expect(distance(r.from, { x: 100, y: 100 })).toBeLessThan(10);
    expect(r.straightness).toBeLessThan(0.8);
  });

  it('turns a head drawn first (at the stroke start) around', () => {
    const pts: Array<[number, number]> = [
      [385, 272],
      [400, 300],
      [416, 271],
      [401, 298],
      ...[...elbow].reverse(),
    ];
    const r = recognizer.recognize(handStroke('e2', pts));
    expect(r.kind).toBe('path');
    if (r.kind !== 'path') return;
    expect(r.barbs).toBe(2);
    expect(distance(r.to, { x: 400, y: 300 })).toBeLessThan(10);
    expect(distance(r.from, { x: 100, y: 100 })).toBeLessThan(10);
  });

  it('reads a headless elbow as a path without barbs', () => {
    const r = recognizer.recognize(handStroke('e3', elbow));
    expect(r).toMatchObject({ kind: 'path', barbs: 0 });
  });

  it('accepts uneven barbs; a tail under ~35% of the main barb leaves one barb', () => {
    const withTail = (tail: [number, number]) =>
      recognizer.recognize(handStroke('e4', [...elbow, [380, 262], [400, 299], tail]));
    // Tail ~22 px next to a ~43 px barb: still a two-barb head.
    expect(withTail([410, 280])).toMatchObject({ kind: 'path', barbs: 2 });
    // Tail ~13 px: one clear barb (accepted only between two nodes, see commitStroke).
    expect(withTail([408, 288])).toMatchObject({ kind: 'path', barbs: 1 });
  });

  it('keeps straight arrows and lines on the straight recognizers', () => {
    expect(
      labelOf(
        recognizer.recognize(
          handStroke('s1', [
            [100, 100],
            [400, 100],
            [380, 88],
            [399, 101],
            [381, 113],
          ]),
        ),
      ),
    ).toBe('arrow');
    expect(
      labelOf(
        recognizer.recognize(
          handStroke('s2', [
            [100, 100],
            [400, 110],
          ]),
        ),
      ),
    ).toBe('line');
  });

  it('rejects zig-zags, spirals and loops', () => {
    const zig: Array<[number, number]> = [0, 1, 2, 3, 4, 5, 6].map((k) => [
      100 + k * 40,
      k % 2 ? 160 : 100,
    ]);
    expect(labelOf(recognizer.recognize(handStroke('n1', zig)))).toBe('unknown');
    const spiral: Array<[number, number]> = Array.from({ length: 120 }, (_, k) => {
      const a = (k / 120) * 5 * Math.PI;
      const r = 10 + k;
      return [300 + r * Math.cos(a), 300 + r * Math.sin(a)];
    });
    expect(labelOf(recognizer.recognize(handStroke('n2', spiral, { jitter: 0.5 })))).toBe(
      'unknown',
    );
    const loop: Array<[number, number]> = [
      [100, 100],
      [300, 100],
      [300, 200],
      [200, 200],
      [200, 50],
      [400, 50],
    ];
    expect(labelOf(recognizer.recognize(handStroke('n3', loop)))).toBe('unknown');
  });

  it('guards: turning, sharp corners, bends and crossings', () => {
    const shape = (pts: Array<[number, number]>) => shaftShape(pts.map(([x, y]) => ({ x, y })));
    expect(shaftOk(shape(elbow))).toBe(true);
    // A "U" (two 90° corners, one bend) passes; a "W" (four bends) does not.
    expect(
      shaftOk(
        shape([
          [0, 0],
          [0, 100],
          [300, 100],
          [300, 0],
        ]),
      ),
    ).toBe(true);
    expect(
      shape([
        [0, 0],
        [50, 100],
        [100, 0],
        [150, 100],
        [200, 0],
      ]).bends,
    ).toBeGreaterThan(2);
    // A hairpin: one corner sharper than allowed.
    expect(
      shaftOk(
        shape([
          [0, 0],
          [300, 0],
          [0, 20],
        ]),
      ),
    ).toBe(false);
  });
});
