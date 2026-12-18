import { describe, expect, it } from 'vitest';
import { distance } from '../../src/geometry';
import { emptyDiagram } from '../../src/model';
import { HeuristicRecognizer, labelOf } from '../../src/recognition';
import type { RecognitionLabel } from '../../src/recognition';
import { resolvePath } from '../../src/ui/commitStroke';
import { loadFixtures } from './fixtures';

const recognizer = new HeuristicRecognizer();
const fixtures = loadFixtures();

/**
 * Variant 6 of the generator's `makeUnknown` is an open arc ("C"/"U", 160–270°).
 * Since bent connectors are recognized, a headless arc is a valid connector
 * candidate (`path`): it becomes an edge only between two nodes and stays a free
 * stroke on its own, which is what these samples were meant to check. The other
 * unknown variants (scribble, zig-zag, spiral, loops, wave, ...) must stay 'unknown'.
 */
const isOpenArc = (file: string, i: number) => file === 'synthetic-unknown.json' && i % 8 === 6;

/**
 * A connector sample whose shaft came out nearly straight may be read as a
 * straight `arrow` (it has a head) or `line` (no head) with the same ends: the
 * edge it makes is the same, so that reading counts as correct.
 */
function straightReadingOfPath(
  result: ReturnType<HeuristicRecognizer['recognize']>,
  meta: Record<string, { x: number; y: number }> | undefined,
): boolean {
  if (!meta?.from || !meta.to) return false;
  if (result.kind !== (meta.head ? 'arrow' : 'line')) return false;
  if (result.kind !== 'arrow' && result.kind !== 'line') return false;
  const tol = Math.max(12, distance(meta.from, meta.to) * 0.08);
  return distance(result.from, meta.from) < tol && distance(result.to, meta.to) < tol;
}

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
      'path',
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
          let label = labelOf(result);
          if (isOpenArc(fixture.file, i) && result.kind === 'path' && label === 'path') {
            expect(result.barbs).toBe(0);
            expect(resolvePath(emptyDiagram(), result).type).toBe('free');
            label = 'unknown';
          }
          if (fixture.expected === 'path' && straightReadingOfPath(result, fixture.meta?.[i])) {
            label = 'path';
          }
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
          if (result.kind === 'path' && meta?.from && meta.to) {
            const tol = Math.max(12, distance(meta.from, meta.to) * 0.08);
            expect(distance(result.from, meta.from)).toBeLessThan(tol);
            expect(distance(result.to, meta.to)).toBeLessThan(tol);
            if (meta.head) expect(result.barbs).toBeGreaterThan(0);
            else expect(result.barbs).toBe(0);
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
