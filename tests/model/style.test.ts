import { describe, expect, it } from 'vitest';
import {
  AUTO,
  MIXED,
  contrastRatio,
  createHistory,
  emptySelection,
  parseHexColor,
  push,
  readableTextOn,
  setStyle,
  styleSummary,
  undo,
} from '../../src/model';
import type { Diagram, ElementIds } from '../../src/model';
import { diagram, edge, node } from '../layout/fixtures';

const sel = (ids: Partial<ElementIds>): ElementIds => ({ ...emptySelection, ...ids });

function sample(): Diagram {
  const d = diagram(
    [node('a', 'rectangle', 0, 0), node('b', 'ellipse', 200, 0)],
    [edge('e', 'a', 'b')],
  );
  d.freeStrokes.f = { id: 'f', points: [{ x: 0, y: 0 }] };
  d.texts.t = { id: 't', position: { x: 0, y: 0 }, text: 'hi' };
  return d;
}

describe('parseHexColor', () => {
  it('accepts #rrggbb and #rrggbbaa only, in lower case', () => {
    expect(parseHexColor('#A1b2C3')).toBe('#a1b2c3');
    expect(parseHexColor('#A1b2C380')).toBe('#a1b2c380');
    for (const bad of [
      'red',
      '#abc',
      '#abcd',
      'url(#x)',
      '#aabbcc;x',
      'rgba(0,0,0,0.5)',
      'a1b2c3',
      '',
      null,
      3,
    ])
      expect(parseHexColor(bad)).toBeNull();
  });

  it('normalizes a fully opaque #rrggbbff to #rrggbb', () => {
    expect(parseHexColor('#A1B2C3FF')).toBe('#a1b2c3');
  });
});

describe('setStyle', () => {
  it('sets each property only on elements that support it', () => {
    const d = setStyle(
      sample(),
      sel({ nodeIds: ['a'], edgeIds: ['e'], strokeIds: ['f'], textIds: ['t'] }),
      { stroke: '#FF0000', fill: '#00ff00', text: '#0000ff' },
    );
    expect(d.nodes.a!.style).toEqual({ stroke: '#ff0000', fill: '#00ff00', text: '#0000ff' });
    expect(d.edges.e!.style).toEqual({ stroke: '#ff0000', text: '#0000ff' });
    expect(d.freeStrokes.f!.style).toEqual({ stroke: '#ff0000' });
    expect(d.texts.t!.style).toEqual({ text: '#0000ff' });
    expect(d.nodes.b!.style).toBeUndefined();
  });

  it('null goes back to auto and drops an empty style', () => {
    const colored = setStyle(sample(), sel({ nodeIds: ['a'] }), {
      stroke: '#111111',
      fill: '#222222',
    });
    const d = setStyle(colored, sel({ nodeIds: ['a'] }), { stroke: null });
    expect(d.nodes.a!.style).toEqual({ fill: '#222222' });
    const auto = setStyle(d, sel({ nodeIds: ['a'] }), { fill: null });
    expect('style' in auto.nodes.a!).toBe(false);
  });

  it('returns the same diagram for a no-op, an invalid colour or a missing element', () => {
    const d = sample();
    expect(setStyle(d, sel({ nodeIds: ['a'] }), { stroke: null })).toBe(d);
    expect(setStyle(d, sel({ nodeIds: ['a'] }), { stroke: 'red' })).toBe(d);
    expect(setStyle(d, sel({ nodeIds: ['zz'] }), { stroke: '#000000' })).toBe(d);
    expect(setStyle(d, sel({ edgeIds: ['e'] }), { fill: '#000000' })).toBe(d);
    const once = setStyle(d, sel({ nodeIds: ['a'] }), { stroke: '#000000' });
    expect(setStyle(once, sel({ nodeIds: ['a'] }), { stroke: '#000000' })).toBe(once);
  });

  it('does not mutate its input and is one undo step', () => {
    const d = sample();
    const h = push(
      createHistory(d),
      setStyle(d, sel({ nodeIds: ['a', 'b'] }), { fill: '#d0ebff' }),
    );
    expect(d.nodes.a!.style).toBeUndefined();
    expect(h.present.nodes.b!.style).toEqual({ fill: '#d0ebff' });
    expect(undo(h).present).toBe(d);
  });
});

describe('styleSummary', () => {
  it('shows the union of supported properties with shared or mixed values', () => {
    const d = setStyle(sample(), sel({ nodeIds: ['a'] }), { stroke: '#ff0000' });
    expect(styleSummary(d, sel({ textIds: ['t'] }))).toEqual({ text: AUTO });
    expect(styleSummary(d, sel({ strokeIds: ['f'], edgeIds: ['e'] }))).toEqual({
      stroke: AUTO,
      text: AUTO,
    });
    expect(styleSummary(d, sel({ nodeIds: ['a', 'b'] }))).toEqual({
      stroke: MIXED,
      fill: AUTO,
      text: AUTO,
    });
    expect(styleSummary(d, sel({ nodeIds: ['a'] })).stroke).toBe('#ff0000');
    expect(styleSummary(d, emptySelection)).toEqual({});
  });
});

describe('readableTextOn', () => {
  it('picks dark text on a light fill and light text on a dark one', () => {
    expect(readableTextOn('#fff3bf')).toBe('#1f2933');
    expect(readableTextOn('#1f2228')).toBe('#f5f7fa');
    // A semi-transparent dark fill: over white it is a light grey, over the dark canvas dark.
    expect(readableTextOn('#1f222833')).toBe('#1f2933');
    expect(readableTextOn('#1f222833', '#16181d')).toBe('#f5f7fa');
    // A pale fill at 20 % over the dark canvas is still dark: light text.
    expect(readableTextOn('#fff3bf33', '#16181d')).toBe('#f5f7fa');
    expect(readableTextOn('#fff3bf33')).toBe('#1f2933');
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
});
