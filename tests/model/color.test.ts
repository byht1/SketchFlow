import { describe, expect, it } from 'vitest';
import {
  alphaToByte,
  alphaToPercent,
  composite,
  formatColor,
  hsvaToColor,
  hsvaToRgba,
  opacityValue,
  parseColorInput,
  parseHexColor,
  parseRgba,
  percentToAlpha,
  rgbaToHsva,
  splitAlpha,
  withAlpha,
} from '../../src/model/color';

describe('parseColorInput', () => {
  it('accepts 3, 4, 6 and 8 hex digits, with or without #, any case', () => {
    expect(parseColorInput('#abc')).toBe('#aabbcc');
    expect(parseColorInput('ABC')).toBe('#aabbcc');
    expect(parseColorInput('#abc8')).toBe('#aabbcc88');
    expect(parseColorInput('1C7ED6')).toBe('#1c7ed6');
    expect(parseColorInput(' #1c7ed680 ')).toBe('#1c7ed680');
  });
  it('normalizes a full alpha away', () => {
    expect(parseColorInput('#1c7ed6ff')).toBe('#1c7ed6');
    expect(parseColorInput('#abcf')).toBe('#aabbcc');
  });
  it('rejects anything else', () => {
    for (const bad of [
      '',
      '#',
      '#ab',
      '#abcde',
      '#abcdefa',
      'red',
      'rgba(0,0,0,.5)',
      'url(#a)',
      '#gg0000',
      null,
      7,
    ])
      expect(parseColorInput(bad)).toBeNull();
  });
});

describe('parseHexColor (stored form)', () => {
  it('accepts only #rrggbb and #rrggbbaa', () => {
    expect(parseHexColor('#AABBCC')).toBe('#aabbcc');
    expect(parseHexColor('#aabbcc00')).toBe('#aabbcc00');
    expect(parseHexColor('#abc')).toBeNull();
    expect(parseHexColor('aabbcc')).toBeNull();
    expect(parseHexColor('#aabbcc;fill:red')).toBeNull();
  });
});

describe('alpha helpers', () => {
  it('converts between alpha, byte and percent', () => {
    expect(alphaToByte(0.5)).toBe(128);
    expect(alphaToPercent(128 / 255)).toBe(50);
    expect(alphaToPercent(0)).toBe(0);
    expect(alphaToPercent(1)).toBe(100);
    expect(percentToAlpha(50)).toBe(128 / 255);
    expect(percentToAlpha(150)).toBe(1);
    expect(percentToAlpha(-3)).toBe(0);
    expect(percentToAlpha(Number.NaN)).toBe(1);
  });
  it('round-trips every percent through the stored byte', () => {
    for (let p = 0; p <= 100; p++) expect(alphaToPercent(percentToAlpha(p))).toBe(p);
  });
  it('splits and replaces the alpha', () => {
    expect(splitAlpha('#1c7ed680')).toEqual({ hex: '#1c7ed6', alpha: 128 / 255 });
    expect(splitAlpha('#1c7ed6')).toEqual({ hex: '#1c7ed6', alpha: 1 });
    expect(withAlpha('#1c7ed6', 0.5)).toBe('#1c7ed680');
    expect(withAlpha('#1c7ed680', 1)).toBe('#1c7ed6');
  });
  it('formats opacity values compactly', () => {
    expect(opacityValue(1)).toBe('1');
    expect(opacityValue(128 / 255)).toBe('0.502');
    expect(opacityValue(0)).toBe('0');
  });
});

describe('formatColor and parseRgba', () => {
  it('round-trip', () => {
    expect(formatColor({ r: 28, g: 126, b: 214, a: 1 })).toBe('#1c7ed6');
    expect(formatColor({ r: 28.4, g: 300, b: -5, a: 0.25 })).toBe('#1cff0040');
    expect(parseRgba('#1c7ed640')).toEqual({ r: 28, g: 126, b: 214, a: 64 / 255 });
  });
});

describe('composite', () => {
  it('paints a translucent colour over an opaque one', () => {
    expect(composite('#00000080', '#ffffff')).toBe('#7f7f7f');
    expect(composite('#ff0000', '#00ff00')).toBe('#ff0000');
    expect(composite('#ff000000', '#00ff00')).toBe('#00ff00');
  });
});

describe('HSV', () => {
  it('converts primaries', () => {
    expect(hsvaToColor({ h: 0, s: 100, v: 100, a: 1 })).toBe('#ff0000');
    expect(hsvaToColor({ h: 120, s: 100, v: 100, a: 1 })).toBe('#00ff00');
    expect(hsvaToColor({ h: 240, s: 100, v: 50, a: 0.5 })).toBe('#00008080');
    expect(hsvaToColor({ h: 360, s: 0, v: 100, a: 1 })).toBe('#ffffff');
  });
  it('round-trips RGB through HSV', () => {
    for (const c of ['#1c7ed6', '#e03131', '#2f9e44', '#868e96', '#000000', '#7950f2']) {
      const rgba = parseRgba(c)!;
      expect(formatColor(hsvaToRgba(rgbaToHsva(rgba)))).toBe(c);
    }
  });
  it('gives grey hue 0', () => {
    expect(rgbaToHsva({ r: 128, g: 128, b: 128, a: 1 }).h).toBe(0);
  });
});
