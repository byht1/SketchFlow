import { describe, expect, it } from 'vitest';
import {
  deserialize,
  FILE_VERSION,
  LIMITS,
  serialize,
  SketchFlowFileError,
} from '../../src/export';
import type { FileErrorCode } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import { readFileText } from '../../src/storage';

const codeOf = (fn: () => unknown): FileErrorCode | null => {
  try {
    fn();
  } catch (err) {
    return err instanceof SketchFlowFileError ? err.code : null;
  }
  return null;
};

describe('SketchFlowFileError codes', () => {
  it('categorizes what is wrong with a file', () => {
    expect(codeOf(() => deserialize('{broken'))).toBe('not-json');
    expect(codeOf(() => deserialize('{"format":"other"}'))).toBe('not-sketchflow');
    expect(
      codeOf(() =>
        deserialize(JSON.stringify({ format: 'sketchflow', version: FILE_VERSION + 1 })),
      ),
    ).toBe('newer-version');
    expect(codeOf(() => deserialize(' '.repeat(LIMITS.jsonLength + 1)))).toBe('too-large');
    const bad = JSON.parse(serialize(emptyDiagram())) as { diagram: { nodes: unknown } };
    bad.diagram.nodes = 7;
    expect(codeOf(() => deserialize(JSON.stringify(bad)))).toBe('invalid');
  });

  it('keeps the technical English detail in the message', () => {
    expect(() => deserialize('{broken')).toThrow(/not valid JSON/);
  });

  it('marks a too-large picked file', async () => {
    const file = new File(['x'.repeat(20)], 'a.json');
    await expect(readFileText(file, 10)).rejects.toMatchObject({ code: 'too-large' });
  });
});
