import { describe, expect, it } from 'vitest';
import {
  MAX_LABEL_LENGTH,
  labelOfElement,
  moveElements,
  normalizeLabel,
  setLabel,
} from '../../src/model';
import { diagram, edge, node } from '../layout/fixtures';

const base = () =>
  diagram([node('a', 'rectangle', 0, 0), node('b', 'ellipse', 0, 200)], [edge('e', 'a', 'b')]);

describe('normalizeLabel', () => {
  it('trims, normalizes line breaks and keeps inner newlines for nodes', () => {
    expect(normalizeLabel('  Hello \r\n world  ')).toBe('Hello\n world');
    expect(normalizeLabel('   ')).toBe('');
  });

  it('joins lines for single-line labels', () => {
    expect(normalizeLabel('yes\n  no', false)).toBe('yes no');
  });

  it('caps very long input', () => {
    expect(normalizeLabel('x'.repeat(MAX_LABEL_LENGTH + 50))).toHaveLength(MAX_LABEL_LENGTH);
  });
});

describe('setLabel', () => {
  it('sets a node label without touching the input', () => {
    const d = base();
    const next = setLabel(d, { type: 'node', id: 'a' }, ' Start ');
    expect(next.nodes.a!.label).toBe('Start');
    expect(d.nodes.a!.label).toBe('');
    expect(next.nodes.b).toBe(d.nodes.b);
    expect(labelOfElement(next, { type: 'node', id: 'a' })).toBe('Start');
  });

  it('sets an edge label on one line', () => {
    const next = setLabel(base(), { type: 'edge', id: 'e' }, 'yes\nplease');
    expect(next.edges.e!.label).toBe('yes please');
  });

  it('returns the same diagram for no-ops', () => {
    const d = base();
    expect(setLabel(d, { type: 'node', id: 'a' }, '   ')).toBe(d);
    expect(setLabel(d, { type: 'node', id: 'missing' }, 'x')).toBe(d);
    expect(setLabel(d, { type: 'free', id: 'a' }, 'x')).toBe(d);
    expect(labelOfElement(d, { type: 'free', id: 'a' })).toBeNull();
  });

  it('clearing an edge label drops its layout position', () => {
    const d = base();
    d.edges.e = { ...d.edges.e!, label: 'x', labelPos: { x: 1, y: 2 } };
    const next = setLabel(d, { type: 'edge', id: 'e' }, '');
    expect(next.edges.e!.label).toBe('');
    expect(next.edges.e!.labelPos).toBeUndefined();
  });
});

describe('moveElements and labelPos', () => {
  const routed = () => {
    const d = base();
    d.edges.e = {
      ...d.edges.e!,
      label: 'go',
      waypoints: [
        { x: 50, y: 70 },
        { x: 50, y: 200 },
      ],
      labelPos: { x: 50, y: 130 },
    };
    return d;
  };

  it('shifts the label with the route when the whole edge moves', () => {
    const next = moveElements(routed(), { nodeIds: ['a', 'b'] }, 10, 5);
    expect(next.edges.e!.labelPos).toEqual({ x: 60, y: 135 });
  });

  it('drops the label position when the route is cleared', () => {
    const next = moveElements(routed(), { nodeIds: ['a'] }, 10, 5);
    expect(next.edges.e!.waypoints).toEqual([]);
    expect(next.edges.e!.labelPos).toBeUndefined();
  });
});
