// @vitest-environment jsdom
/** Exports always use the light palette, whatever theme the UI shows. */
import { afterEach, describe, expect, it } from 'vitest';
import { SVG_COLORS, toDrawio, toSvg } from '../../src/export';
import { sample } from './sample';

afterEach(() => {
  delete document.documentElement.dataset.theme;
  document.documentElement.removeAttribute('style');
});

describe('export colours do not follow the UI theme', () => {
  it('SVG and draw.io are identical in light and dark UI themes', () => {
    document.documentElement.dataset.theme = 'light';
    const svgLight = toSvg(sample());
    const drawioLight = toDrawio(sample());
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.setProperty('--sf-ink', '#e4e7eb');
    document.documentElement.style.setProperty('--sf-bg', '#16181d');
    expect(toSvg(sample())).toBe(svgLight);
    expect(toDrawio(sample())).toBe(drawioLight);
  });

  it('SVG uses fixed light colours, never CSS variables', () => {
    const svg = toSvg(sample());
    expect(svg).not.toContain('var(');
    expect(SVG_COLORS.background).toBe('#ffffff');
    expect(svg).toContain(`fill="${SVG_COLORS.background}"`);
    expect(svg).toContain(`stroke="${SVG_COLORS.ink}"`);
    expect(svg).not.toMatch(/#16181d|#e4e7eb/i);
  });
});
