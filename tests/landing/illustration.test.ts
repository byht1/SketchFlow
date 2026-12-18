// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { alignedSvg, random, sketchSvg } from '../../src/landing/illustration';
import { sampleLabels, sketchDiagram } from '../../src/landing/sample';
import { alignedSamples } from '../../src/landing/sampleLayout';
import { edgePolyline } from '../../src/render/edgeGeometry';
import { LANGUAGES } from '../../src/ui/i18n';

const parse = (svg: string): Document => new DOMParser().parseFromString(svg, 'image/svg+xml');
const opts = { title: 'Sample', id: 'x' };
const samples = await alignedSamples();

describe('landing sample', () => {
  it('uses the translated labels', () => {
    const d = sketchDiagram(sampleLabels('uk'));
    expect(d.nodes.idea!.label).toBe('Ідея');
    expect(d.edges.e3!.label).toBe('так');
  });

  it('is laid out by the editor layout in every language, top to bottom', () => {
    for (const lang of LANGUAGES) {
      const d = samples[lang];
      const y = (id: string) => d.nodes[id]!.bounds.y;
      expect(y('idea'), lang).toBeLessThan(y('sketch'));
      expect(y('sketch'), lang).toBeLessThan(y('check'));
      expect(y('check'), lang).toBeLessThan(y('align'));
      expect(y('align'), lang).toBe(y('label'));
      // Orthogonal routes, as Align draws them.
      for (const e of Object.values(d.edges)) {
        const pts = edgePolyline(d, e);
        for (let i = 1; i < pts.length; i++) {
          const [a, b] = [pts[i - 1]!, pts[i]!];
          expect(
            Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)),
            `${lang} ${e.id}`,
          ).toBeLessThan(0.5);
        }
      }
    }
  });
});

describe('landing illustration', () => {
  const sketch = sketchDiagram(sampleLabels('en'));

  it('draws the sketch deterministically from a seed', () => {
    expect(sketchSvg(sketch, opts)).toBe(sketchSvg(sketch, opts));
    expect(sketchSvg(sketch, { ...opts, seed: 1 })).not.toBe(sketchSvg(sketch, opts));
    const r = random(42);
    const values = Array.from({ length: 100 }, r);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('produces well-formed, labelled SVG for both pictures', () => {
    for (const svg of [sketchSvg(sketch, opts), alignedSvg(samples.en, opts)]) {
      const doc = parse(svg);
      expect(doc.querySelector('parsererror')).toBeNull();
      const root = doc.documentElement;
      expect(root.getAttribute('role')).toBe('img');
      expect(root.getAttribute('aria-labelledby')).toBe('x-title');
      expect(doc.getElementById('x-title')!.textContent).toBe('Sample');
      expect(root.getAttribute('viewBox')).toMatch(/^-?\d+ -?\d+ \d+ \d+$/);
    }
  });

  it('draws every node and edge and label', () => {
    const doc = parse(alignedSvg(samples.en, opts));
    expect(doc.querySelectorAll('.sf-ill-node')).toHaveLength(5);
    expect(doc.querySelectorAll('.sf-ill-edge')).toHaveLength(4);
    const text = doc.documentElement.textContent!;
    for (const label of Object.values(sampleLabels('en'))) expect(text).toContain(label);
    // The sketch: one stroke per shape, three per arrow (line and a V head).
    expect(parse(sketchSvg(sketch, opts)).querySelectorAll('.sf-ill-pencil')).toHaveLength(
      5 + 4 * 3,
    );
  });

  it('uses theme classes, not fixed colours', () => {
    const svg = alignedSvg(samples.en, opts) + sketchSvg(sketch, opts);
    expect(svg).not.toMatch(/fill="#|stroke="#/);
  });

  it('escapes labels', () => {
    const evil = sketchDiagram({ ...sampleLabels('en'), idea: '<b>&"' });
    for (const svg of [sketchSvg(evil, opts), alignedSvg(evil, opts)]) {
      expect(svg).toContain('&lt;b&gt;&amp;');
      expect(parse(svg).querySelector('b')).toBeNull();
    }
  });
});
