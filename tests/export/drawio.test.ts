// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlLabel, sideFraction, toDrawio } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import { node } from '../layout/fixtures';
import { sample } from './sample';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
const cell = (doc: Document, id: string) => doc.querySelector(`mxCell[id="${id}"]`)!;

describe('toDrawio', () => {
  const doc = parse(toDrawio(sample()));

  it('is well-formed and has the mxfile structure with cells 0 and 1', () => {
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(doc.documentElement.tagName).toBe('mxfile');
    const root = doc.querySelector('mxfile > diagram > mxGraphModel > root')!;
    expect(root).not.toBeNull();
    const cells = [...root.children];
    expect(cells[0]!.getAttribute('id')).toBe('0');
    expect(cells[1]!.getAttribute('id')).toBe('1');
    expect(cells[1]!.getAttribute('parent')).toBe('0');
  });

  it('maps node shapes to vertex styles with geometry', () => {
    expect(cell(doc, 'node-a').getAttribute('style')).toBe('rounded=1;whiteSpace=wrap;html=1;');
    expect(cell(doc, 'node-b').getAttribute('style')).toMatch(/^ellipse;/);
    expect(cell(doc, 'node-c').getAttribute('style')).toMatch(/^rhombus;/);
    expect(cell(doc, 'node-a').getAttribute('vertex')).toBe('1');
    const geo = cell(doc, 'node-c').querySelector('mxGeometry')!;
    expect(['x', 'y', 'width', 'height'].map((k) => geo.getAttribute(k))).toEqual([
      '240',
      '160',
      '128',
      '96',
    ]);
  });

  it('escapes labels for html=1 and XML', () => {
    expect(cell(doc, 'node-a').getAttribute('value')).toBe('Start &lt;&amp;&gt; &quot;go&quot;');
    expect(cell(doc, 'node-b').getAttribute('value')).toBe("It's<br>fine");
    expect(cell(doc, 'edge-e1').getAttribute('value')).toBe('yes &amp; no');
  });

  it('binds edge ends to vertices and keeps the arrow kind', () => {
    const e1 = cell(doc, 'edge-e1');
    expect(e1.getAttribute('edge')).toBe('1');
    expect(e1.getAttribute('source')).toBe('node-a');
    expect(e1.getAttribute('target')).toBe('node-b');
    expect(e1.getAttribute('style')).toContain('endArrow=classic;');
    expect(e1.getAttribute('style')).not.toContain('edgeStyle');
    expect(cell(doc, 'edge-e2').getAttribute('style')).toContain('endArrow=none;');
  });

  it('writes a laid-out route as orthogonal points without the ends on node sides', () => {
    const e2 = cell(doc, 'edge-e2');
    const style = e2.getAttribute('style')!;
    expect(style).toContain('edgeStyle=orthogonalEdgeStyle;');
    expect(style).toContain('exitX=1;exitY=0.5;');
    expect(style).toContain('entryX=0.5;entryY=0;');
    const pts = [...e2.querySelectorAll('Array[as="points"] > mxPoint')].map((p) => [
      p.getAttribute('x'),
      p.getAttribute('y'),
    ]);
    expect(pts).toEqual([['304', '32']]);
  });

  it('uses sourcePoint/targetPoint for unbound ends', () => {
    const e3 = cell(doc, 'edge-e3');
    expect(e3.getAttribute('source')).toBe('node-c');
    expect(e3.hasAttribute('target')).toBe(false);
    const tp = e3.querySelector('mxPoint[as="targetPoint"]')!;
    expect([tp.getAttribute('x'), tp.getAttribute('y')]).toEqual(['500', '400']);
    expect(e3.querySelector('mxPoint[as="sourcePoint"]')).toBeNull();
  });

  it('exports free strokes as unconnected curved lines', () => {
    const f = cell(doc, 'stroke-f1');
    expect(f.getAttribute('edge')).toBe('1');
    expect(f.getAttribute('style')).toContain('curved=1;');
    expect(f.getAttribute('style')).toContain('endArrow=none;');
    expect(f.querySelector('mxPoint[as="sourcePoint"]')!.getAttribute('x')).toBe('-40');
    expect(f.querySelector('mxPoint[as="targetPoint"]')!.getAttribute('x')).toBe('0');
  });

  it('exports an empty diagram with only the root cells', () => {
    const empty = parse(toDrawio(emptyDiagram()));
    expect(empty.querySelectorAll('mxCell')).toHaveLength(2);
  });
});

describe('drawio helpers', () => {
  it('htmlLabel escapes HTML and turns line breaks into <br>', () => {
    expect(htmlLabel(' a<b>\nc&d ')).toBe('a&lt;b&gt;<br>c&amp;d');
  });

  it('sideFraction finds points on the bounds outline only', () => {
    const n = node('n', 'rectangle', 0, 0, 100, 50);
    expect(sideFraction(n, { x: 100, y: 25 })).toEqual({ x: 1, y: 0.5 });
    expect(sideFraction(n, { x: 25, y: 50 })).toEqual({ x: 0.25, y: 1 });
    expect(sideFraction(n, { x: 50, y: 25 })).toBeNull();
    expect(sideFraction(n, { x: 200, y: 25 })).toBeNull();
  });
});
