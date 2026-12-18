/**
 * Dev "record stroke" mode: collect real strokes and download them as a test fixture
 * (`tests/fixtures/strokes/*.json`, format `{ expected, strokes }`).
 *
 * Turn it on with `?record` in the URL, or toggle it with Alt+R.
 */
import type { Stroke } from '../input/types.ts';
import type { RecognitionLabel } from '../recognition/types.ts';

export const RECORD_KINDS: readonly RecognitionLabel[] = [
  'rectangle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
  'arrowhead',
  'path',
  'unknown',
];

export interface StrokeFixtureFile {
  expected: RecognitionLabel;
  strokes: Stroke[];
}

export function recordModeFromUrl(search: string): boolean {
  return new URLSearchParams(search).has('record');
}

export interface KeyLike {
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** Alt+R, matched by physical key so it works in any keyboard layout. */
export function isRecordShortcut(e: KeyLike): boolean {
  return e.code === 'KeyR' && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export function buildFixture(expected: RecognitionLabel, strokes: Stroke[]): StrokeFixtureFile {
  return {
    expected,
    strokes: strokes.map((s) => ({
      id: s.id,
      points: s.points.map((p) => {
        const out: Stroke['points'][number] = {
          x: round2(p.x),
          y: round2(p.y),
          t: Math.round(p.t),
        };
        if (p.pressure !== undefined) out.pressure = round2(p.pressure);
        return out;
      }),
    })),
  };
}

export function fixtureFileName(expected: RecognitionLabel, now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-` +
    `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return `recorded-${expected}-${stamp}.json`;
}

/** Browser-only: save a fixture as a JSON file. */
export function downloadFixture(fixture: StrokeFixtureFile): void {
  const blob = new Blob([JSON.stringify(fixture, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fixtureFileName(fixture.expected, new Date());
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
