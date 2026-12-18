// @vitest-environment jsdom
/**
 * Every shape kind goes through every per-kind mapping: sizing, the shared SVG
 * shapes, draw.io, Mermaid and the file format. A new kind that misses one fails here.
 */
import { describe, expect, it } from 'vitest';
import { deserialize, serialize, toDrawio, toMermaid, toSvg } from '../../src/export';
import { VERTEX_STYLE } from '../../src/export/drawio';
import { LABEL_FIT, STANDARD_SIZE } from '../../src/layout/sizing';
import { SHAPE_KINDS, isShapeKind } from '../../src/model';
import type { RecognizedShapeKind } from '../../src/recognition';
import { shapeSvg } from '../../src/render/shapeSvg';
import { diagram, node } from '../layout/fixtures';

const parse = (xml: string, type: DOMParserSupportedType) =>
  new DOMParser().parseFromString(xml, type);

describe('shape kinds', () => {
  it('lists six kinds; the recognizer draws three of them', () => {
    expect(SHAPE_KINDS).toEqual([
      'rectangle',
      'rounded',
      'ellipse',
      'diamond',
      'parallelogram',
      'cylinder',
    ]);
    const recognized: RecognizedShapeKind[] = ['rectangle', 'ellipse', 'diamond'];
    for (const k of recognized) expect(isShapeKind(k)).toBe(true);
    expect(isShapeKind('circle')).toBe(false);
    expect(isShapeKind(undefined)).toBe(false);
  });

  it('has a grid-aligned standard size and a label fit per kind', () => {
    for (const k of SHAPE_KINDS) {
      const { width, height } = STANDARD_SIZE[k];
      expect(width % 16, k).toBe(0);
      expect(height % 8, k).toBe(0);
      expect(LABEL_FIT[k], k).toBeDefined();
    }
  });

  it('draws every kind with SVG elements (a body, a detail only for the cylinder)', () => {
    for (const k of SHAPE_KINDS) {
      const s = shapeSvg(k, { x: 0, y: 0, width: 160, height: 80 });
      expect(['rect', 'ellipse', 'polygon', 'path'], k).toContain(s.body.tag);
      expect(s.detail !== null, k).toBe(k === 'cylinder');
    }
    expect(shapeSvg('rounded', { x: 0, y: 0, width: 160, height: 64 }).body.attrs.rx).toBe('32');
  });

  // Centers on one line, so Mermaid's reading order is the library order.
  const all = () =>
    diagram(
      SHAPE_KINDS.map((k, i) => {
        const { width, height } = STANDARD_SIZE[k];
        return node(k, k, i * 200, -height / 2, width, height);
      }),
    );

  it('exports every kind to SVG', () => {
    const doc = parse(toSvg(all()), 'image/svg+xml');
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    // rectangle + rounded → rect (+ background rect); cylinder → body and detail paths.
    expect(doc.querySelectorAll('rect')).toHaveLength(3);
    expect(doc.querySelectorAll('polygon')).toHaveLength(2);
    expect(doc.querySelectorAll('ellipse')).toHaveLength(1);
    expect(
      [...doc.querySelectorAll('svg > g path')].filter((p) => p.getAttribute('fill') !== 'none'),
    ).toHaveLength(1);
  });

  it('exports every kind to draw.io with a native style', () => {
    const doc = parse(toDrawio(all()), 'application/xml');
    for (const k of SHAPE_KINDS) {
      const style = doc.querySelector(`mxCell[id="node-${k}"]`)!.getAttribute('style')!;
      expect(style.startsWith(VERTEX_STYLE[k]), k).toBe(true);
    }
    const style = (k: string) => doc.querySelector(`mxCell[id="node-${k}"]`)!.getAttribute('style');
    expect(style('rounded')).toContain('arcSize=50');
    expect(style('parallelogram')).toMatch(/shape=parallelogram;.*size=17\.15;$/);
    expect(style('cylinder')).toMatch(/shape=cylinder3;.*size=12;$/);
  });

  it('exports every kind to Mermaid with a distinct syntax', () => {
    const lines = toMermaid(all()).split('\n').slice(1, 7);
    expect(lines).toEqual([
      '  n1[" "]',
      '  n2(" ")',
      '  n3([" "])',
      '  n4{" "}',
      '  n5[/" "/]',
      '  n6[(" ")]',
    ]);
  });

  it('saves and opens every kind', () => {
    const d = all();
    expect(Object.values(deserialize(serialize(d)).nodes).map((n) => n.shape)).toEqual([
      ...SHAPE_KINDS,
    ]);
  });
});
