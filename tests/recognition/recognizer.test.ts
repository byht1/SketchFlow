import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/geometry';
import { distance, resample } from '../../src/geometry';
import type { Stroke } from '../../src/input/types';
import { HeuristicRecognizer, labelOf, MIN_CONFIDENCE } from '../../src/recognition';
import type { Recognition } from '../../src/recognition';

const recognizer = new HeuristicRecognizer();

function strokeFrom(path: Vec[], step = 4): Stroke {
  const len = path.slice(1).reduce((s, p, i) => s + distance(path[i]!, p), 0);
  const pts = resample(path, Math.max(2, Math.round(len / step)));
  return { id: 'test', points: pts.map((p, i) => ({ ...p, t: i * 10 })) };
}

const rectPath = (x: number, y: number, w: number, h: number): Vec[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
  { x, y },
];

function arrowPath(
  from: Vec,
  angleDeg: number,
  len: number,
  head: number,
): { path: Vec[]; to: Vec } {
  const a = (angleDeg * Math.PI) / 180;
  const to = { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len };
  const back = a + Math.PI;
  const s = (30 * Math.PI) / 180;
  const h1 = { x: to.x + Math.cos(back + s) * head, y: to.y + Math.sin(back + s) * head };
  const h2 = { x: to.x + Math.cos(back - s) * head, y: to.y + Math.sin(back - s) * head };
  return { path: [from, to, h1, to, h2], to };
}

describe('HeuristicRecognizer', () => {
  it('returns unknown for empty, single-point and tiny strokes', () => {
    expect(recognizer.recognize({ id: 'a', points: [] }).kind).toBe('unknown');
    expect(recognizer.recognize({ id: 'b', points: [{ x: 1, y: 1, t: 0 }] }).kind).toBe('unknown');
    expect(recognizer.recognize(strokeFrom(rectPath(10, 10, 5, 4), 1)).kind).toBe('unknown');
  });

  it('recognizes a clean rectangle with its bounds', () => {
    const r = recognizer.recognize(strokeFrom(rectPath(100, 50, 200, 120)));
    expect(r.kind).toBe('shape');
    if (r.kind !== 'shape') return;
    expect(r.shape).toBe('rectangle');
    expect(r.confidence).toBeGreaterThan(0.8);
    expect(r.bounds.x).toBeCloseTo(100, 0);
    expect(r.bounds.y).toBeCloseTo(50, 0);
    expect(r.bounds.width).toBeCloseTo(200, 0);
    expect(r.bounds.height).toBeCloseTo(120, 0);
  });

  it('recognizes a clean circle as an ellipse', () => {
    const circle = Array.from({ length: 101 }, (_, i) => {
      const a = (i / 100) * 2 * Math.PI;
      return { x: 300 + 80 * Math.cos(a), y: 200 + 80 * Math.sin(a) };
    });
    const r = recognizer.recognize(strokeFrom(circle));
    expect(r.kind === 'shape' && r.shape).toBe('ellipse');
  });

  it('recognizes a clean diamond', () => {
    const d = [
      { x: 200, y: 100 },
      { x: 300, y: 180 },
      { x: 200, y: 260 },
      { x: 100, y: 180 },
      { x: 200, y: 100 },
    ];
    const r = recognizer.recognize(strokeFrom(d));
    expect(r.kind === 'shape' && r.shape).toBe('diamond');
  });

  it('recognizes a straight line with its endpoints', () => {
    const r = recognizer.recognize(
      strokeFrom([
        { x: 10, y: 20 },
        { x: 210, y: 120 },
      ]),
    );
    expect(r.kind).toBe('line');
    if (r.kind !== 'line') return;
    expect(distance(r.from, { x: 10, y: 20 })).toBeLessThan(2);
    expect(distance(r.to, { x: 210, y: 120 })).toBeLessThan(2);
  });

  it.each([0, 45, 90, 135, 180, 225, 270, 315])('recognizes a one-stroke arrow at %i°', (angle) => {
    const from = { x: 400, y: 400 };
    const { path, to } = arrowPath(from, angle, 180, 25);
    const r = recognizer.recognize(strokeFrom(path, 3));
    expect(r.kind).toBe('arrow');
    if (r.kind !== 'arrow') return;
    expect(distance(r.to, to)).toBeLessThan(6);
    expect(distance(r.from, from)).toBeLessThan(6);
  });

  it('recognizes an arrow whose head is drawn first', () => {
    const from = { x: 100, y: 100 };
    const { path, to } = arrowPath(from, 20, 200, 25);
    const r = recognizer.recognize(strokeFrom([...path].reverse(), 3));
    expect(r.kind).toBe('arrow');
    if (r.kind !== 'arrow') return;
    expect(distance(r.to, to)).toBeLessThan(6);
  });

  it('recognizes a lone V as an arrowhead with its tip', () => {
    const tip = { x: 200, y: 200 };
    const r = recognizer.recognize(strokeFrom([{ x: 180, y: 185 }, tip, { x: 180, y: 215 }], 2));
    expect(r.kind).toBe('arrowhead');
    if (r.kind !== 'arrowhead') return;
    expect(distance(r.tip, tip)).toBeLessThan(3);
  });

  it('keeps confidence in [0, 1] for many random strokes', () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let k = 0; k < 50; k++) {
      const pts = Array.from({ length: 2 + Math.floor(rnd() * 40) }, () => ({
        x: rnd() * 300,
        y: rnd() * 300,
      }));
      const r = recognizer.recognize(strokeFrom(pts));
      expect(r.confidence).toBeGreaterThanOrEqual(0);
      expect(r.confidence).toBeLessThanOrEqual(1);
    }
  });
});

describe('labelOf', () => {
  it('maps recognitions to flat labels', () => {
    const bounds = { x: 0, y: 0, width: 1, height: 1 };
    expect(labelOf({ kind: 'shape', shape: 'diamond', bounds, confidence: 0.9 })).toBe('diamond');
    expect(labelOf({ kind: 'line', from: bounds, to: bounds, confidence: 0.9 })).toBe('line');
    expect(labelOf({ kind: 'unknown', confidence: 0.2 })).toBe('unknown');
  });

  it('treats low-confidence recognitions as unknown', () => {
    const r: Recognition = {
      kind: 'arrowhead',
      tip: { x: 0, y: 0 },
      confidence: MIN_CONFIDENCE - 0.01,
    };
    expect(labelOf(r)).toBe('unknown');
    expect(labelOf({ ...r, confidence: MIN_CONFIDENCE })).toBe('arrowhead');
  });
});
