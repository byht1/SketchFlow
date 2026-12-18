import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Vec } from '../../src/geometry/types.ts';
import type { Stroke } from '../../src/input/types.ts';
import type { RecognitionLabel } from '../../src/recognition/types.ts';

export interface StrokeFixture {
  file: string;
  expected: RecognitionLabel;
  strokes: Stroke[];
  meta?: Array<Record<string, Vec>>;
}

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'strokes');

export function loadFixtures(): StrokeFixture[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const data = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Omit<StrokeFixture, 'file'>;
      return { file, ...data };
    });
}
