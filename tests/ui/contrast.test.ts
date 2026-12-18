/**
 * WCAG AA contrast of the main theme token pairs, read from the real tokens.css.
 * Text needs 4.5:1; non-text graphics (strokes, focus borders) need 3:1.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readableTextOn } from '../../src/model/style';
import { FILL_PRESETS, INK_PRESETS } from '../../src/ui/palette';

type Rgba = [number, number, number, number];

const css = readFileSync(resolve(process.cwd(), 'src/ui/tokens.css'), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--sf-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]),
  );
}

function parseColor(v: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(v.trim());
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1]!.split(',').map(Number);
    return [r!, g!, b!, a];
  }
  throw new Error(`unsupported colour ${v}`);
}

/** `top` painted over the opaque `under`. */
const over = (top: Rgba, under: Rgba): Rgba => {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i]! * a + under[i]! * (1 - a)).concat(1) as Rgba;
};

const luminance = ([r, g, b]: Rgba): number => {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

const contrast = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const light = tokens(':root');
const themes = {
  light,
  dark: { ...light, ...tokens(":root[data-theme='dark']") },
};

// [foreground, background, minimum ratio]
const PAIRS: [string, string, number][] = [
  ['--sf-ink', '--sf-bg', 4.5],
  ['--sf-ink-soft', '--sf-bg', 4.5],
  ['--sf-ink', '--sf-node-fill', 4.5],
  ['--sf-ink', '--sf-surface', 4.5],
  ['--sf-ink', '--sf-surface-hover', 4.5],
  ['--sf-ink', '--sf-panel', 4.5],
  ['--sf-ink-soft', '--sf-panel', 4.5],
  ['--sf-ink-soft', '--sf-surface', 4.5],
  ['--sf-accent-text', '--sf-surface', 4.5],
  ['--sf-accent-text', '--sf-accent-soft', 4.5],
  ['--sf-accent-text', '--sf-accent-soft-hover', 4.5],
  ['--sf-error', '--sf-panel', 4.5],
  ['--sf-ok', '--sf-panel', 4.5],
  ['--sf-miss', '--sf-panel', 4.5],
  // Landing page: links on the page, the primary button (page colour on accent).
  ['--sf-accent-text', '--sf-bg', 4.5],
  ['--sf-bg', '--sf-accent-text', 4.5],
  // Non-text: strokes, arrowheads, the live stroke and selection on the canvas.
  ['--sf-ink', '--sf-node-fill', 3],
  ['--sf-ink-soft', '--sf-bg', 3],
  ['--sf-live', '--sf-bg', 3],
  ['--sf-live', '--sf-node-fill', 3],
  // Tool feedback: eraser trail, resize handles, the selected tool.
  ['--sf-eraser', '--sf-bg', 3],
  ['--sf-eraser', '--sf-node-fill', 3],
  ['--sf-live', '--sf-surface', 3],
  ['--sf-live', '--sf-panel', 3],
  // Connection point dots and the highlighted port, on the canvas and on shapes.
  ['--sf-port', '--sf-bg', 3],
  ['--sf-port', '--sf-node-fill', 3],
  ['--sf-port-active', '--sf-bg', 3],
  ['--sf-port-active', '--sf-node-fill', 3],
  // Colour picker: field text, captions, focus and error borders on the sunken fields;
  // the handle ring on its shadow.
  ['--sf-ink', '--sf-surface-sunken', 4.5],
  ['--sf-ink-soft', '--sf-surface-sunken', 4.5],
  ['--sf-ink-soft', '--sf-surface', 4.5],
  ['--sf-accent-text', '--sf-accent-soft', 4.5],
  ['--sf-live', '--sf-surface-sunken', 3],
  ['--sf-error', '--sf-surface-sunken', 3],
  // Smart alignment guides on the canvas and on shapes; the gap and size labels.
  ['--sf-guide', '--sf-bg', 3],
  ['--sf-guide', '--sf-node-fill', 3],
  ['--sf-guide-text', '--sf-guide', 4.5],
  // Raw strokes waiting for formatting; the count badge on Format.
  ['--sf-pending', '--sf-bg', 3],
  ['--sf-pending', '--sf-node-fill', 3],
  ['--sf-surface', '--sf-accent-text', 4.5],
];

describe('theme contrast (WCAG AA)', () => {
  it('(the formula gives 21:1 for black on white)', () => {
    expect(contrast([0, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(21, 5);
  });

  for (const [name, vars] of Object.entries(themes)) {
    const bg = parseColor(vars['--sf-bg']!);
    // Translucent panels sit on the page background.
    const color = (token: string) => over(parseColor(vars[token]!), bg);
    for (const [fg, back, min] of PAIRS) {
      it(`${name}: ${fg} on ${back} ≥ ${min}`, () => {
        expect(contrast(color(fg), color(back))).toBeGreaterThanOrEqual(min);
      });
    }
  }

  // Preset colours are stored as they are and shown in both themes (src/ui/palette.ts).
  const hex = (c: string) => parseColor(c);
  for (const { color, name } of INK_PRESETS) {
    for (const [theme, vars] of Object.entries(themes)) {
      for (const back of ['--sf-bg', '--sf-node-fill']) {
        it(`ink preset ${name} on ${theme} ${back} ≥ 3`, () => {
          expect(contrast(hex(color), parseColor(vars[back]!))).toBeGreaterThanOrEqual(3);
        });
      }
    }
  }
  for (const { color, name } of FILL_PRESETS) {
    it(`fill preset ${name}: auto text on it ≥ 4.5`, () => {
      expect(contrast(hex(readableTextOn(color)), hex(color))).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('auto text stays legible on any custom fill (mid-greys are the worst case)', () => {
    for (const fill of ['#000000', '#ffffff', '#777777', '#1c7ed6', '#e03131', '#ffff00'])
      expect(contrast(hex(readableTextOn(fill)), hex(fill))).toBeGreaterThanOrEqual(3);
  });
  for (const [name, vars] of Object.entries(themes)) {
    it(`${name}: the transparency checkerboard is visible but quiet`, () => {
      const ratio = contrast(
        parseColor(vars['--sf-checker-a']!),
        parseColor(vars['--sf-checker-b']!),
      );
      expect(ratio).toBeGreaterThanOrEqual(1.15);
      expect(ratio).toBeLessThanOrEqual(1.6);
    });
    it(`${name}: the picker handle ring stands out from its shadow`, () => {
      const bg = parseColor(vars['--sf-surface']!);
      const ring = over(parseColor(vars['--sf-handle-ring']!), bg);
      const shadow = over(parseColor(vars['--sf-handle-shadow']!), bg);
      expect(contrast(ring, shadow)).toBeGreaterThanOrEqual(1.5);
    });
  }

  it('has 8 distinct presets of each kind', () => {
    expect(new Set(INK_PRESETS.map((p) => p.color)).size).toBe(8);
    expect(new Set(FILL_PRESETS.map((p) => p.color)).size).toBe(8);
  });

  it('the dark theme overrides every light token', () => {
    expect(Object.keys(tokens(":root[data-theme='dark']")).sort()).toEqual(
      Object.keys(light).sort(),
    );
  });
});
