import { describe, expect, it } from 'vitest';
import { deserialize, FILE_VERSION, serialize } from '../../src/export';
import { migrate } from '../../src/export/json';
import { sample } from './sample';

const file = (version: number, diagram: unknown) =>
  JSON.stringify({ format: 'sketchflow', version, diagram });

const node = (style?: unknown) => ({
  nodes: {
    a: {
      id: 'a',
      shape: 'rectangle',
      bounds: { x: 0, y: 0, width: 10, height: 10 },
      ...(style === undefined ? {} : { style }),
    },
  },
});

describe('file format version 2 features', () => {
  it('writes the current version', () => {
    expect(JSON.parse(serialize(sample())).version).toBe(FILE_VERSION);
  });

  it('round-trips free texts and colours', () => {
    const d = sample();
    d.texts = {
      t1: {
        id: 't1',
        position: { x: 10, y: 20 },
        text: 'Note\nline 2',
        style: { text: '#c92a2a' },
      },
      t2: { id: 't2', position: { x: -5, y: 0 }, text: 'plain' },
    };
    d.nodes.a!.style = { stroke: '#1c7ed6', fill: '#d0ebff', text: '#1f2933' };
    d.edges.e1!.style = { stroke: '#2f9e44' };
    d.freeStrokes.f1!.style = { stroke: '#7048e8' };
    expect(deserialize(serialize(d))).toEqual(d);
  });

  it('migrates a version 1 file: no texts, no colours', () => {
    const v1 = { format: 'sketchflow', version: 1, diagram: node() };
    expect(migrate(v1)).toEqual({
      format: 'sketchflow',
      version: 3,
      diagram: { ...node(), texts: {} },
    });
    const d = deserialize(JSON.stringify(v1));
    expect(d.texts).toEqual({});
    expect(d.nodes.a!.style).toBeUndefined();
  });

  it('migrates a version 2 file to version 3 (ports are filled in by the parser)', () => {
    const v2 = { format: 'sketchflow', version: 2, diagram: {} };
    expect(migrate(v2)).toEqual({ ...v2, version: 3 });
    const v3 = { format: 'sketchflow', version: 3, diagram: {} };
    expect(migrate(v3)).toBe(v3);
  });

  it('stores colours in lower case and drops an empty style', () => {
    expect(deserialize(file(2, node({ stroke: '#AABBCC' }))).nodes.a!.style).toEqual({
      stroke: '#aabbcc',
    });
    expect(deserialize(file(2, node({}))).nodes.a!.style).toBeUndefined();
  });

  it('reads only the colours an element supports', () => {
    const d = deserialize(
      file(2, {
        ...node({ stroke: '#000000', other: 'x' }),
        edges: {
          e: {
            id: 'e',
            source: { nodeId: null, point: { x: 0, y: 0 } },
            target: { nodeId: null, point: { x: 1, y: 1 } },
            directed: true,
            style: { stroke: '#111111', fill: '#222222' },
          },
        },
      }),
    );
    expect(d.nodes.a!.style).toEqual({ stroke: '#000000' });
    expect(d.edges.e!.style).toEqual({ stroke: '#111111' });
  });

  for (const bad of [
    'red',
    '#abc',
    '#abcdeg',
    '#aabbccdd',
    'url(#x)',
    'url(javascript:alert(1))',
    'red;background:url(x)',
    '#aabbcc;fill:red',
    ' #aabbcc',
    'rgb(0,0,0)',
    '',
    12,
    null,
  ])
    it(`rejects the colour ${JSON.stringify(bad)}`, () => {
      expect(() => deserialize(file(2, node({ fill: bad })))).toThrow(
        /nodes\["a"\]\.style\.fill must be a colour/,
      );
    });

  it('rejects a style that is not an object', () => {
    expect(() => deserialize(file(2, node('red')))).toThrow(/style must be an object/);
  });

  it('validates free texts', () => {
    const text = (t: Record<string, unknown>) =>
      file(2, { texts: { t: { id: 't', position: { x: 0, y: 0 }, text: 'x', ...t } } });
    expect(deserialize(text({})).texts.t).toEqual({ id: 't', position: { x: 0, y: 0 }, text: 'x' });
    expect(() => deserialize(text({ text: '  ' }))).toThrow(/text must not be empty/);
    expect(() => deserialize(text({ text: 5 }))).toThrow(/text must be a string/);
    expect(() => deserialize(text({ position: { x: 'a', y: 0 } }))).toThrow(/position\.x/);
    expect(() => deserialize(text({ style: { text: 'blue' } }))).toThrow(/style\.text/);
    expect(() => deserialize(text({ id: 'other' }))).toThrow(/must equal its key/);
  });
});
