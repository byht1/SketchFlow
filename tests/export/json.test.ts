import { describe, expect, it } from 'vitest';
import { deserialize, FILE_VERSION, LIMITS, serialize } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import { sample } from './sample';

const wrap = (diagram: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ format: 'sketchflow', version: 1, diagram, ...extra });

/** A valid file as a plain object, for corrupting one field at a time. */
const raw = () => JSON.parse(serialize(sample())) as { diagram: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('serialize / deserialize', () => {
  it('writes the envelope', () => {
    const file = JSON.parse(serialize(emptyDiagram()));
    expect(file).toEqual({ format: 'sketchflow', version: FILE_VERSION, diagram: emptyDiagram() });
  });

  it('round-trips every element, label, route, label position and setting', () => {
    const d = sample();
    d.settings = { direction: 'RIGHT', autoLayout: true };
    expect(deserialize(serialize(d))).toEqual(d);
  });

  it('fills defaults for optional fields', () => {
    const d = deserialize(
      wrap({
        nodes: {
          a: { id: 'a', shape: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 } },
        },
        edges: {
          e: {
            id: 'e',
            source: { nodeId: 'a', point: { x: 0, y: 0 } },
            target: { nodeId: null, point: { x: 50, y: 50 } },
            directed: true,
          },
        },
      }),
    );
    expect(d.nodes.a!.label).toBe('');
    expect(d.edges.e).toMatchObject({ waypoints: [], label: '' });
    expect(d.freeStrokes).toEqual({});
    expect(d.settings).toEqual(emptyDiagram().settings);
  });

  it('unbinds edge ends that point at missing nodes', () => {
    const f = raw();
    f.diagram.edges.e1.target.nodeId = 'ghost';
    const d = deserialize(JSON.stringify(f));
    // It loses its port too.
    expect(d.edges.e1!.target).toEqual({ nodeId: null, point: f.diagram.edges.e1.target.point });
    expect(d.edges.e1!.source.nodeId).toBe('a');
  });

  it('drops unknown fields', () => {
    const f = raw();
    f.diagram.nodes.a.onclick = 'alert(1)';
    f.diagram.extra = 1;
    const d = deserialize(JSON.stringify(f));
    expect(Object.keys(d.nodes.a!).sort()).toEqual(['bounds', 'id', 'label', 'shape']);
    expect(Object.keys(d).sort()).toEqual(['edges', 'freeStrokes', 'nodes', 'settings', 'texts']);
  });
});

describe('deserialize rejects invalid input', () => {
  const bad: [string, () => string, RegExp][] = [
    ['non-JSON text', () => 'not json', /not valid JSON/],
    ['a JSON array', () => '[]', /file must be an object/],
    [
      'another format',
      () => JSON.stringify({ format: 'drawio', version: 1, diagram: {} }),
      /format/,
    ],
    ['a newer version', () => wrap({}, { version: 6 }), /Unsupported SketchFlow file version 6/],
    ['a bad version', () => wrap({}, { version: '1' }), /version must be 1 to 5/],
    [
      'a missing diagram',
      () => JSON.stringify({ format: 'sketchflow', version: 1 }),
      /diagram must be an object/,
    ],
    [
      'an unknown shape',
      () => {
        const f = raw();
        f.diagram.nodes.a.shape = 'star';
        return JSON.stringify(f);
      },
      /nodes\["a"\]\.shape must be one of/,
    ],
    [
      'a NaN-like coordinate',
      () => serialize(sample()).replace('"width": 160', '"width": "160"'),
      /bounds\.width must be a finite number/,
    ],
    [
      'a negative size',
      () => {
        const f = raw();
        f.diagram.nodes.a.bounds.height = -1;
        return JSON.stringify(f);
      },
      /bounds\.height must be between 0/,
    ],
    [
      'a huge coordinate',
      () => {
        const f = raw();
        f.diagram.nodes.a.bounds.x = 1e300;
        return JSON.stringify(f);
      },
      /bounds\.x must be between/,
    ],
    [
      'an id that differs from its key',
      () => {
        const f = raw();
        f.diagram.nodes.a.id = 'z';
        return JSON.stringify(f);
      },
      /must equal its key/,
    ],
    [
      'a constructor id',
      () =>
        wrap({
          nodes: {
            constructor: {
              id: 'constructor',
              shape: 'rectangle',
              bounds: { x: 0, y: 0, width: 1, height: 1 },
            },
          },
        }),
      /must be a non-empty id/,
    ],
    [
      'a non-boolean directed flag',
      () => {
        const f = raw();
        f.diagram.edges.e1.directed = 'yes';
        return JSON.stringify(f);
      },
      /directed must be true or false/,
    ],
    [
      'an edge end without a point',
      () => {
        const f = raw();
        delete f.diagram.edges.e1.source.point;
        return JSON.stringify(f);
      },
      /source\.point must be an object/,
    ],
    [
      'an over-long label',
      () => {
        const f = raw();
        f.diagram.nodes.a.label = 'x'.repeat(5000);
        return JSON.stringify(f);
      },
      /label must be at most/,
    ],
    [
      'an empty free stroke',
      () => {
        const f = raw();
        f.diagram.freeStrokes.f1.points = [];
        return JSON.stringify(f);
      },
      /points must have at least 1/,
    ],
    [
      'a bad direction',
      () => wrap({ settings: { direction: 'UP' } }),
      /settings\.direction must be one of/,
    ],
    [
      'too many elements',
      () =>
        wrap({
          nodes: Object.fromEntries(
            Array.from({ length: LIMITS.elements + 1 }, (_, i) => [`n${i}`, {}]),
          ),
        }),
      /at most/,
    ],
  ];

  it.each(bad)('rejects %s', (_name, input, message) => {
    expect(() => deserialize(input())).toThrow(message);
  });

  it('never pollutes Object.prototype', () => {
    const text =
      '{"format":"sketchflow","version":1,"diagram":{"nodes":{"__proto__":{"id":"__proto__","shape":"rectangle","bounds":{"x":0,"y":0,"width":1,"height":1}}}}}';
    expect(() => deserialize(text)).toThrow(/id/);
    expect(({} as Record<string, unknown>).shape).toBeUndefined();
  });

  it('rejects non-string input', () => {
    expect(() => deserialize(42 as unknown as string)).toThrow(/must be text/);
  });
});
