import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { groupOutlines, JOIN_DISTANCE, joinStrokes } from '../../src/recognition/group';

const s = (id: string, pts: [number, number][]): Stroke => ({
  id,
  points: pts.map(([x, y], i) => ({ x, y, t: 100 + i })),
});

describe('joinStrokes', () => {
  it('walks reversed parts backward, closes the loop and renumbers times', () => {
    const a = s('a', [
      [0, 0],
      [10, 0],
    ]);
    const b = s('b', [
      [0, 10],
      [10, 10],
    ]);
    const j = joinStrokes(
      [a, b],
      [
        { index: 0, reversed: false },
        { index: 1, reversed: true },
      ],
      true,
    );
    expect(j.id).toBe('a+b');
    expect(j.points.map((p) => [p.x, p.y])).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ]);
    expect(j.points.map((p) => p.t)).toEqual([100, 110, 120, 130, 140]);
  });
});

describe('groupOutlines', () => {
  const square = [
    s('top', [
      [0, 0],
      [100, 0],
    ]),
    s('right', [
      [100, 0],
      [100, 100],
    ]),
    s('bottom', [
      [0, 100],
      [100, 100],
    ]),
    s('left', [
      [0, 100],
      [0, 0],
    ]),
  ];

  it('finds a closed loop and passes it to the recognizer once', () => {
    const seen: string[] = [];
    const groups = groupOutlines(
      square,
      () => true,
      (j) => {
        seen.push(j.id);
        return 'box';
      },
    );
    expect(seen).toEqual(['top+right+bottom+left']);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.members).toEqual([0, 1, 2, 3]);
  });

  it('skips non-candidates and loops the recognizer rejects', () => {
    expect(
      groupOutlines(
        square,
        (i) => i !== 2,
        () => 'box',
      ),
    ).toEqual([]);
    expect(
      groupOutlines(
        square,
        () => true,
        () => null,
      ),
    ).toEqual([]);
  });

  it(`needs ends within ${JOIN_DISTANCE} px`, () => {
    const gap = JOIN_DISTANCE + 2;
    const apart = [
      square[0]!,
      s('right', [
        [100 + gap, 0],
        [100 + gap, 100],
      ]),
      square[2]!,
      square[3]!,
    ];
    expect(
      groupOutlines(
        apart,
        () => true,
        () => 'box',
      ),
    ).toEqual([]);
  });

  it('never uses more than four strokes', () => {
    const five = [
      ...square.slice(0, 3),
      s('l1', [
        [0, 100],
        [0, 50],
      ]),
      s('l2', [
        [0, 50],
        [0, 0],
      ]),
    ];
    expect(
      groupOutlines(
        five,
        () => true,
        () => 'box',
      ),
    ).toEqual([]);
  });
});
