import { describe, expect, it } from 'vitest';
import { distance } from '../../src/geometry';
import { HeuristicRecognizer, labelOf } from '../../src/recognition';
import type { RecognitionLabel } from '../../src/recognition';
import { loadFixtures } from './fixtures';

const recognizer = new HeuristicRecognizer();
const fixtures = loadFixtures();

describe('fixtures are present', () => {
  it('has at least 15 samples for every kind', () => {
    const counts = new Map<RecognitionLabel, number>();
    for (const f of fixtures)
      counts.set(f.expected, (counts.get(f.expected) ?? 0) + f.strokes.length);
    for (const kind of [
      'rectangle',
      'ellipse',
      'diamond',
      'line',
      'arrow',
      'arrowhead',
      'unknown',
    ] as const) {
      expect(counts.get(kind) ?? 0, kind).toBeGreaterThanOrEqual(15);
    }
  });
});

describe('HeuristicRecognizer on stroke fixtures', () => {
  const perKind = new Map<RecognitionLabel, { ok: number; total: number; misses: string[] }>();

  for (const fixture of fixtures) {
    describe(fixture.file, () => {
      fixture.strokes.forEach((stroke, i) => {
        it(`${stroke.id} → ${fixture.expected}`, () => {
          const result = recognizer.recognize(stroke);
          const label = labelOf(result);
          const stat = perKind.get(fixture.expected) ?? { ok: 0, total: 0, misses: [] };
          stat.total++;
          if (label === fixture.expected) stat.ok++;
          else stat.misses.push(`${stroke.id}:${label}(${result.confidence.toFixed(2)})`);
          perKind.set(fixture.expected, stat);

          expect(result.confidence).toBeGreaterThanOrEqual(0);
          expect(result.confidence).toBeLessThanOrEqual(1);
          expect(label).toBe(fixture.expected);

          const meta = fixture.meta?.[i];
          if (result.kind === 'arrow' && meta?.to && meta.from) {
            const len = distance(meta.from, meta.to);
            expect(distance(result.to, meta.to)).toBeLessThan(Math.max(10, len * 0.12));
            expect(distance(result.from, meta.from)).toBeLessThan(Math.max(10, len * 0.12));
          }
          if (result.kind === 'arrowhead' && meta?.tip) {
            expect(distance(result.tip, meta.tip)).toBeLessThan(8);
          }
          if (result.kind === 'shape') {
            const xs = stroke.points.map((p) => p.x);
            const ys = stroke.points.map((p) => p.y);
            const w = Math.max(...xs) - Math.min(...xs);
            const h = Math.max(...ys) - Math.min(...ys);
            // Bounds are close to the stroke's own extent (rotation is straightened, so allow slack).
            expect(result.bounds.width).toBeGreaterThan(w * 0.75);
            expect(result.bounds.width).toBeLessThan(w * 1.1);
            expect(result.bounds.height).toBeGreaterThan(h * 0.75);
            expect(result.bounds.height).toBeLessThan(h * 1.1);
          }
        });
      });
    });
  }

  it('reports per-kind accuracy (≥ 90% each)', () => {
    const lines: string[] = [];
    for (const [kind, s] of perKind) {
      const pct = (100 * s.ok) / s.total;
      lines.push(
        `${kind.padEnd(10)} ${s.ok}/${s.total} (${pct.toFixed(1)}%) ${s.misses.join(' ')}`,
      );
    }
    console.log(`Per-kind accuracy:\n${lines.join('\n')}`);
    for (const [kind, s] of perKind)
      expect((100 * s.ok) / s.total, kind).toBeGreaterThanOrEqual(90);
  });
});
