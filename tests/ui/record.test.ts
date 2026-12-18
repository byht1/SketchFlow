import { describe, expect, it } from 'vitest';
import {
  buildFixture,
  fixtureFileName,
  isRecordShortcut,
  recordModeFromUrl,
} from '../../src/ui/record';

describe('record mode', () => {
  it('turns on with ?record in the URL', () => {
    expect(recordModeFromUrl('?record')).toBe(true);
    expect(recordModeFromUrl('?a=1&record=1')).toBe(true);
    expect(recordModeFromUrl('')).toBe(false);
    expect(recordModeFromUrl('?recording')).toBe(false);
  });

  it('recognizes the Alt+R shortcut by physical key', () => {
    expect(
      isRecordShortcut({
        code: 'KeyR',
        altKey: true,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBe(true);
    expect(
      isRecordShortcut({
        code: 'KeyR',
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBe(false);
    expect(
      isRecordShortcut({
        code: 'KeyR',
        altKey: true,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
      }),
    ).toBe(false);
  });

  it('builds a fixture in the test format', () => {
    const strokes = [{ id: 'a', points: [{ x: 1.23456, y: 2, t: 10.7 }] }];
    expect(buildFixture('diamond', strokes)).toEqual({
      expected: 'diamond',
      strokes: [{ id: 'a', points: [{ x: 1.23, y: 2, t: 11 }] }],
    });
  });

  it('names the download file after the kind', () => {
    expect(fixtureFileName('arrow', new Date(Date.UTC(2026, 11, 18, 9, 5, 7)))).toBe(
      'recorded-arrow-20261218-090507.json',
    );
  });
});
