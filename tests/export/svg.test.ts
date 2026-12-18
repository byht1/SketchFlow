// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { contentBounds, pngScale, svgDocument, toSvg } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import { sample } from './sample';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'image/svg+xml');
const noError = (doc: Document) => expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);

describe('toSvg', () => {
  it('(the parser used here reports malformed XML)', () => {
    expect(parse('<svg><g></svg>').getElementsByTagName('parsererror').length).toBeGreaterThan(0);
    expect(parse('<svg>a & b</svg>').getElementsByTagName('parsererror').length).toBeGreaterThan(0);
  });

  it('is well-formed XML with an svg root, viewBox and size', () => {
    const doc = parse(toSvg(sample()));
    noError(doc);
    const svg = doc.documentElement;
    expect(svg.tagName).toBe('svg');
    expect(svg.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
    const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    expect(Number(svg.getAttribute('width'))).toBe(w);
    expect(Number(svg.getAttribute('height'))).toBe(h);
    // Content spans from the free stroke (x=-40) to the unbound edge end (500, 400).
    expect(x).toBeLessThanOrEqual(-40 - 24);
    expect(x! + w!).toBeGreaterThanOrEqual(500 + 24);
    expect(y).toBeLessThanOrEqual(-24);
    expect(y! + h!).toBeGreaterThanOrEqual(400 + 24);
  });

  it('draws a white background, shapes, edges, the arrow marker and free strokes', () => {
    const doc = parse(toSvg(sample()));
    const bg = doc.querySelector('svg > rect')!;
    expect(bg.getAttribute('fill')).toBe('#ffffff');
    expect(doc.querySelectorAll('ellipse')).toHaveLength(1);
    expect(doc.querySelectorAll('polygon')).toHaveLength(1);
    expect(doc.querySelector('marker#sf-arrow')).not.toBeNull();
    const withMarker = doc.querySelectorAll('path[marker-end="url(#sf-arrow)"]');
    expect(withMarker).toHaveLength(2); // e1, e3 directed; e2 is a line
    const softPaths = doc.querySelectorAll('path[stroke="#52606d"]');
    expect(softPaths).toHaveLength(1);
  });

  it('uses inline styles only (no class or style sheet)', () => {
    const svg = toSvg(sample());
    expect(svg).not.toContain('class=');
    expect(svg).not.toContain('<style');
  });

  it('escapes labels and keeps their text', () => {
    const doc = parse(toSvg(sample()));
    const texts = [...doc.querySelectorAll('text')].map((t) => t.textContent);
    expect(texts).toContain('Start <&> "go"');
    expect(texts).toContain("It'sfine"); // two tspans
    expect(texts).toContain('yes & no');
    expect(texts).toContain('side');
  });

  it('puts the laid-out edge label at its layout position', () => {
    const doc = parse(toSvg(sample()));
    const side = [...doc.querySelectorAll('text')].find((t) => t.textContent === 'side')!;
    expect([side.getAttribute('x'), side.getAttribute('y')]).toEqual(['232', '32']);
  });

  it('drops characters that XML forbids', () => {
    const d = sample();
    d.nodes.a = { ...d.nodes.a!, label: 'bad\u0001\u0008char\uD800' };
    const doc = parse(toSvg(d));
    noError(doc);
    expect([...doc.querySelectorAll('text')].map((t) => t.textContent)).toContain('badchar');
  });

  it('exports an empty diagram as a small blank image', () => {
    const { svg, width, height } = svgDocument(emptyDiagram());
    noError(parse(svg));
    expect([width, height]).toEqual([48, 48]);
    expect(contentBounds(emptyDiagram())).toBeNull();
  });
});

describe('pngScale', () => {
  it('keeps the requested scale for normal sizes and limits huge images', () => {
    expect(pngScale(400, 300, 2)).toBe(2);
    expect(pngScale(10000, 100, 2)).toBeCloseTo(8192 / 10000);
  });
});
