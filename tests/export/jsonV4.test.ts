import { describe, expect, it } from 'vitest';
import { deserialize, FILE_VERSION, serialize } from '../../src/export';
import { migrate } from '../../src/export/json';
import { sample } from './sample';

const file = (version: number, diagram: unknown) =>
  JSON.stringify({ format: 'sketchflow', version, diagram });

const node = (style: unknown) => ({
  nodes: {
    a: { id: 'a', shape: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 }, style },
  },
});

describe('file format version 4 (transparency)', () => {
  it('writes version 4 and round-trips semi-transparent colours', () => {
    expect(FILE_VERSION).toBe(4);
    const d = sample();
    d.nodes.a!.style = { stroke: '#1c7ed680', fill: '#d0ebff33', text: '#c92a2a' };
    d.edges.e1!.style = { stroke: '#2f9e4440', text: '#7048e8cc' };
    d.freeStrokes.f1!.style = { stroke: '#e8590c80' };
    d.texts.t = { id: 't', position: { x: 0, y: 0 }, text: 'hi', style: { text: '#00000080' } };
    expect(deserialize(serialize(d))).toEqual(d);
  });

  it('stores colours in lower case and drops a full alpha', () => {
    const d = deserialize(file(4, node({ stroke: '#AABBCC80', fill: '#AABBCCFF' })));
    expect(d.nodes.a!.style).toEqual({ stroke: '#aabbcc80', fill: '#aabbcc' });
  });

  for (const bad of [
    '#abc',
    '#abcd',
    'rgba(0,0,0,0.5)',
    'url(#x)',
    '#aabbccdd;x',
    '#aabbccd',
    'red',
  ])
    it(`rejects the colour ${JSON.stringify(bad)}`, () => {
      expect(() => deserialize(file(4, node({ fill: bad })))).toThrow(
        /nodes\["a"\]\.style\.fill must be a colour/,
      );
    });

  it.each([1, 2, 3])('a version %i file may not hold #rrggbbaa', (version) => {
    expect(() => deserialize(file(version, node({ fill: '#aabbcc80' })))).toThrow(
      /must be a colour like #1a2b3c\./,
    );
  });

  it('migrates a version 3 file with its colours unchanged', () => {
    const v3 = { format: 'sketchflow', version: 3, diagram: node({ fill: '#aabbcc' }) };
    expect(migrate(v3)).toEqual({ ...v3, version: 4 });
    expect(deserialize(JSON.stringify(v3)).nodes.a!.style).toEqual({ fill: '#aabbcc' });
  });
});
