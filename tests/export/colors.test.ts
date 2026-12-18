// @vitest-environment jsdom
/** Explicit colours and free text in every export. */
import { describe, expect, it } from 'vitest';
import { contentBounds, SVG_COLORS, toDrawio, toMermaid, toSvg } from '../../src/export';
import type { Diagram } from '../../src/model';
import { sample } from './sample';

function colored(): Diagram {
  const d = sample();
  d.nodes.a!.style = { stroke: '#1c7ed6', fill: '#d0ebff', text: '#c92a2a' };
  d.nodes.b!.style = { fill: '#343a40' }; // auto text on a dark fill
  d.edges.e1!.style = { stroke: '#2f9e44', text: '#7048e8' };
  d.edges.e3!.style = { stroke: '#2f9e44' };
  d.freeStrokes.f1!.style = { stroke: '#e8590c' };
  d.texts.t1 = {
    id: 't1',
    position: { x: 600, y: 600 },
    text: 'Note <1>\nline',
    style: { text: '#c92a2a' },
  };
  d.texts.t2 = { id: 't2', position: { x: 600, y: 700 }, text: 'auto' };
  return d;
}

const parse = (xml: string, type: DOMParserSupportedType) =>
  new DOMParser().parseFromString(xml, type);

describe('SVG export with colours and free text', () => {
  const doc = parse(toSvg(colored()), 'image/svg+xml');

  it('is well-formed', () => {
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
  });

  it('paints nodes with their explicit colours, the rest with the light palette', () => {
    const rects = [...doc.querySelectorAll('svg > g rect')];
    const a = rects.find((r) => r.getAttribute('stroke') === '#1c7ed6')!;
    expect(a.getAttribute('fill')).toBe('#d0ebff');
    const c = doc.querySelector('svg > g polygon')!;
    expect(c.getAttribute('fill')).toBe(SVG_COLORS.nodeFill);
    expect(c.getAttribute('stroke')).toBe(SVG_COLORS.ink);
    const labels = [...doc.querySelectorAll('svg > g text')];
    expect(labels.find((t) => t.textContent!.startsWith('Start'))!.getAttribute('fill')).toBe(
      '#c92a2a',
    );
    // Auto text on a dark fill turns light.
    expect(labels.find((t) => t.textContent!.startsWith("It's"))!.getAttribute('fill')).toBe(
      '#f5f7fa',
    );
  });

  it('gives each edge colour its own arrowhead marker', () => {
    const markers = [...doc.querySelectorAll('defs marker')];
    expect(markers.map((m) => m.id)).toEqual(['sf-arrow', 'sf-arrow-2f9e44']);
    expect(markers[1]!.querySelector('path')!.getAttribute('fill')).toBe('#2f9e44');
    const green = [...doc.querySelectorAll('svg > g path')].filter(
      (p) => p.getAttribute('stroke') === '#2f9e44',
    );
    expect(green).toHaveLength(2);
    for (const p of green) expect(p.getAttribute('marker-end')).toBe('url(#sf-arrow-2f9e44)');
    expect(doc.querySelector('path[stroke="#e8590c"]')).not.toBeNull();
  });

  it('draws free text with its colour and includes it in the bounds', () => {
    const texts = [...doc.querySelectorAll('svg > g text')];
    const note = texts.find((t) => t.textContent!.startsWith('Note'))!;
    expect(note.getAttribute('fill')).toBe('#c92a2a');
    expect([...note.querySelectorAll('tspan')].map((s) => s.textContent)).toEqual([
      'Note <1>',
      'line',
    ]);
    expect(texts.find((t) => t.textContent === 'auto')!.getAttribute('fill')).toBe(SVG_COLORS.ink);
    const b = contentBounds(colored())!;
    expect(b.y + b.height).toBeGreaterThanOrEqual(700);
  });
});

describe('draw.io export with colours and free text', () => {
  const doc = parse(toDrawio(colored()), 'application/xml');
  const style = (id: string) => doc.querySelector(`mxCell[id="${id}"]`)!.getAttribute('style')!;

  it('adds strokeColor, fillColor and fontColor', () => {
    expect(style('node-a')).toContain('strokeColor=#1c7ed6;fillColor=#d0ebff;fontColor=#c92a2a;');
    expect(style('node-b')).toContain('fillColor=#343a40;fontColor=#f5f7fa;');
    expect(style('node-c')).not.toMatch(/Color=/);
    expect(style('edge-e1')).toContain('strokeColor=#2f9e44;fontColor=#7048e8;');
    expect(style('stroke-f1')).toContain('strokeColor=#e8590c;');
  });

  it('writes free text as a text cell', () => {
    const cell = doc.querySelector('mxCell[id="text-t1"]')!;
    expect(cell.getAttribute('vertex')).toBe('1');
    expect(style('text-t1')).toMatch(/^text;html=1;.*fontColor=#c92a2a;$/);
    expect(cell.getAttribute('value')).toBe('Note &lt;1&gt;<br>line');
    expect(style('text-t2')).not.toContain('fontColor');
  });
});

describe('Mermaid export with colours and free text', () => {
  const lines = toMermaid(colored()).trimEnd().split('\n');

  it('writes style and linkStyle lines', () => {
    expect(lines).toContain('  style n1 stroke:#1c7ed6,fill:#d0ebff,color:#c92a2a');
    expect(lines).toContain('  style n2 fill:#343a40,color:#f5f7fa');
    expect(lines.some((l) => l.startsWith('  style n3'))).toBe(false);
    // e1 (n1 → n2) is the first edge in the output; e3 is unconnected and skipped.
    expect(lines).toContain('  linkStyle 0 stroke:#2f9e44,color:#7048e8');
    expect(lines.filter((l) => l.startsWith('  linkStyle'))).toHaveLength(1);
  });

  it('counts skipped free texts', () => {
    expect(lines.at(-1)).toBe(
      '  %% skipped: 1 unconnected edge(s), 1 free stroke(s), 2 free text(s)',
    );
  });
});
