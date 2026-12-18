import { afterEach, describe, expect, it } from 'vitest';
import {
  CHAR_WIDTH,
  clipLines,
  edgeLabelSize,
  estimateTextWidth,
  setTextMeasurer,
  textWidth,
  wrapText,
} from '../../src/shared/text';

afterEach(() => setTextMeasurer(null));

describe('text metrics', () => {
  it('estimates width per character and scales with font size', () => {
    expect(estimateTextWidth('abcd')).toBe(4 * CHAR_WIDTH);
    expect(estimateTextWidth('ab', 28)).toBe(4 * CHAR_WIDTH);
    expect(textWidth('abc')).toBe(3 * CHAR_WIDTH);
  });

  it('uses an installed measurer', () => {
    setTextMeasurer((t) => t.length);
    expect(textWidth('abc')).toBe(3);
  });

  it('sizes the edge label halo', () => {
    expect(edgeLabelSize('yes')).toEqual({
      width: Math.ceil(3 * 13 * (7.5 / 14)) + 12,
      height: 20,
    });
  });
});

describe('wrapText', () => {
  // 7.5 px per char: 60 px = 8 chars.
  it('wraps greedily by words', () => {
    expect(wrapText('one two three four', 60)).toEqual(['one two', 'three', 'four']);
  });

  it('keeps explicit line breaks and breaks long words', () => {
    expect(wrapText('a\nabcdefghijkl', 60)).toEqual(['a', 'abcdefgh', 'ijkl']);
  });

  it('returns no lines for blank text', () => {
    expect(wrapText('   ', 60)).toEqual([]);
  });
});

describe('clipLines', () => {
  it('keeps lines that fit', () => {
    expect(clipLines(['a', 'b'], 2, 60)).toEqual(['a', 'b']);
  });

  it('ends the last kept line with an ellipsis that fits', () => {
    expect(clipLines(['abcdefgh', 'x', 'y'], 1, 60)).toEqual(['abcdefg…']);
    expect(clipLines(['ab', 'cd', 'ef'], 2, 60)).toEqual(['ab', 'cd…']);
  });
});
