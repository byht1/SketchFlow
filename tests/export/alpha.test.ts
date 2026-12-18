// @vitest-environment jsdom
/** Semi-transparent colours in the renderer helpers and every export. */
import { describe, expect, it } from 'vitest';
import { toDrawio, toMermaid, toSvg } from '../../src/export';
import type { Diagram } from '../../src/model';
import { arrowColors, markerId, nodePaint, paintParts, paintStyle } from '../../src/render/paint';
import { sample } from './sample';

function translucent(): Diagram {
  const d = sample();
  d.nodes.a!.style = { stroke: '#1c7ed680', fill: '#d0ebff40', text: '#c92a2acc' };
  d.nodes.b!.style = { fill: '#1f222833' }; // auto text, judged over white
  d.edges.e1!.style = { stroke: '#2f9e4480', text: '#7048e8' };
  d.edges.e2!.style = { stroke: '#2f9e44' };
  d.freeStrokes.f1!.style = { stroke: '#e8590c80' };
  d.texts.t1 = {
    id: 't1',
    position: { x: 600, y: 600 },
    text: 'Note',
    style: { text: '#c92a2a80' },
  };
  return d;
}

describe('paint helpers', () => {
  it('split a colour into #rrggbb and an opacity', () => {
    expect(paintParts('#1c7ed6')).toEqual({ color: '#1c7ed6' });
    expect(paintParts('#1c7ed680')).toEqual({ color: '#1c7ed6', opacity: '0.502' });
    expect(paintStyle({ fill: '#d0ebff40', stroke: '#1c7ed6' })).toEqual({
      fill: '#d0ebff',
      fillOpacity: '0.251',
      stroke: '#1c7ed6',
    });
    expect(paintStyle({})).toEqual({});
  });

  it('give each colour and opacity its own arrowhead marker id', () => {
    expect(markerId('m')).toBe('m');
    expect(markerId('m', '#2f9e44')).toBe('m-2f9e44');
    expect(markerId('m', '#2f9e4480')).toBe('m-2f9e4480');
    const d = translucent();
    for (const e of Object.values(d.edges)) e.directed = true;
    d.edges.e3!.style = { stroke: '#2f9e4480' };
    expect(arrowColors(d)).toEqual(['#2f9e44', '#2f9e4480']);
  });

  it('choose auto text for a translucent fill over the surface under it', () => {
    const d = translucent();
    expect(nodePaint(d.nodes.b!).text).toBe('#1f2933');
    expect(nodePaint(d.nodes.b!, '#16181d').text).toBe('#f5f7fa');
  });
});

const parse = (xml: string, type: DOMParserSupportedType) =>
  new DOMParser().parseFromString(xml, type);

describe('SVG export with transparency', () => {
  const doc = parse(toSvg(translucent()), 'image/svg+xml');

  it('uses #rrggbb plus fill-opacity / stroke-opacity, never 8-digit hex', () => {
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(toSvg(translucent())).not.toMatch(/#[0-9a-f]{8}\b/);
    const a = [...doc.querySelectorAll('svg > g rect')].find(
      (r) => r.getAttribute('stroke') === '#1c7ed6',
    )!;
    expect(a.getAttribute('stroke-opacity')).toBe('0.502');
    expect(a.getAttribute('fill')).toBe('#d0ebff');
    expect(a.getAttribute('fill-opacity')).toBe('0.251');
  });

  it('gives translucent edges a marker with the same colour and opacity', () => {
    const edge = [...doc.querySelectorAll('path')].find(
      (p) => p.getAttribute('stroke') === '#2f9e44' && p.getAttribute('stroke-opacity'),
    )!;
    expect(edge.getAttribute('stroke-opacity')).toBe('0.502');
    expect(edge.getAttribute('marker-end')).toBe('url(#sf-arrow-2f9e4480)');
    const head = doc.querySelector('marker[id="sf-arrow-2f9e4480"] path')!;
    expect(head.getAttribute('fill')).toBe('#2f9e44');
    expect(head.getAttribute('fill-opacity')).toBe('0.502');
  });

  it('writes text and free-stroke opacity', () => {
    const texts = [...doc.querySelectorAll('text')];
    expect(texts.some((t) => t.getAttribute('fill-opacity') === '0.8')).toBe(true);
    const stroke = [...doc.querySelectorAll('path')].find(
      (p) => p.getAttribute('stroke') === '#e8590c',
    )!;
    expect(stroke.getAttribute('stroke-opacity')).toBe('0.502');
  });
});

describe('draw.io export with transparency', () => {
  const doc = parse(toDrawio(translucent()), 'application/xml');
  const style = (id: string) => doc.querySelector(`mxCell[id="${id}"]`)!.getAttribute('style')!;

  it('adds strokeOpacity, fillOpacity and textOpacity (0–100)', () => {
    expect(style('node-a')).toContain(
      'strokeColor=#1c7ed6;strokeOpacity=50;fillColor=#d0ebff;fillOpacity=25;fontColor=#c92a2a;textOpacity=80;',
    );
    expect(style('edge-e1')).toContain('strokeColor=#2f9e44;strokeOpacity=50;fontColor=#7048e8;');
    expect(style('edge-e2')).not.toContain('Opacity');
    expect(style('stroke-f1')).toContain('strokeColor=#e8590c;strokeOpacity=50;');
    expect(style('text-t1')).toContain('fontColor=#c92a2a;textOpacity=50;');
  });
});

describe('Mermaid export with transparency', () => {
  const lines = toMermaid(translucent()).trimEnd().split('\n');

  it('writes hex plus *-opacity (Mermaid rejects rgba) and 8-digit hex for text', () => {
    expect(lines).toContain(
      '  style n1 stroke:#1c7ed6,stroke-opacity:0.502,fill:#d0ebff,fill-opacity:0.251,color:#c92a2acc',
    );
    expect(lines).toContain('  linkStyle 0 stroke:#2f9e44,stroke-opacity:0.502,color:#7048e8');
    expect(lines.join('\n')).not.toContain('rgba(');
  });
});
