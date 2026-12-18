import { describe, expect, it } from 'vitest';
import { deserialize, FILE_VERSION, serialize } from '../../src/export';
import { migrate } from '../../src/export/json';
import {
  createPendingStroke,
  emptyDiagram,
  addFreeStroke,
  hasPending,
  pendingStrokes,
} from '../../src/model';
import { sample } from './sample';

const file = (version: number, diagram: unknown) =>
  JSON.stringify({ format: 'sketchflow', version, diagram });

const stroke = (extra: Record<string, unknown>) => ({
  freeStrokes: {
    f: {
      id: 'f',
      points: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
      ],
      ...extra,
    },
  },
});

describe('file format version 5 (pending strokes)', () => {
  it('writes version 5 and round-trips pending strokes in drawing order', () => {
    expect(FILE_VERSION).toBe(5);
    let d = sample();
    const a = createPendingStroke([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
    const b = {
      ...createPendingStroke([
        { x: 9, y: 9 },
        { x: 8, y: 7 },
      ]),
      style: { stroke: '#e8590c80' },
    };
    d = addFreeStroke(addFreeStroke(d, a), b);
    const back = deserialize(serialize(d));
    expect(back).toEqual(d);
    expect(pendingStrokes(back).map((s) => s.id)).toEqual([a.id, b.id]);
    expect(hasPending(back)).toBe(true);
    expect(hasPending(emptyDiagram())).toBe(false);
  });

  it('reads `pending: false` as a plain free stroke', () => {
    expect(deserialize(file(5, stroke({ pending: false }))).freeStrokes.f).toEqual({
      id: 'f',
      points: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
      ],
    });
  });

  it.each(['yes', 1, null, {}])('rejects pending %j', (bad) => {
    expect(() => deserialize(file(5, stroke({ pending: bad })))).toThrow(
      /freeStrokes\["f"\]\.pending must be true or absent/,
    );
  });

  it.each([1, 2, 3, 4])('a version %i file may not hold pending strokes', (version) => {
    expect(() => deserialize(file(version, stroke({ pending: true })))).toThrow(
      /pending is not allowed before file version 5/,
    );
  });

  it('migrates a version 4 file unchanged', () => {
    const v4 = { format: 'sketchflow', version: 4, diagram: stroke({}) };
    expect(migrate(v4)).toEqual({ ...v4, version: 5 });
    expect(deserialize(JSON.stringify(v4)).freeStrokes.f!.pending).toBeUndefined();
  });
});
