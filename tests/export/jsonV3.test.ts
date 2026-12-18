import { describe, expect, it } from 'vitest';
import { deserialize, FILE_VERSION, serialize } from '../../src/export';
import { portPoint } from '../../src/model';
import { sample } from './sample';

const file = (version: number, diagram: unknown) =>
  JSON.stringify({ format: 'sketchflow', version, diagram });

const rect = (id: string, x: number, y: number) => ({
  id,
  shape: 'rectangle',
  bounds: { x, y, width: 100, height: 60 },
});

/** a (0,0) above b (0,200), and c (300,200) to the right of b. */
const nodes = { a: rect('a', 0, 0), b: rect('b', 0, 200), c: rect('c', 300, 200) };

const edgeOf = (source: object, target: object, extra: object = {}) => ({
  id: 'e',
  source,
  target,
  directed: true,
  ...extra,
});

describe('file format version 3 (connection points)', () => {
  it('writes the current version and round-trips ports and locked ports', () => {
    expect(FILE_VERSION).toBe(5);
    const d = sample();
    const text = serialize(d);
    expect(JSON.parse(text).version).toBe(5);
    const back = deserialize(text);
    expect(back).toEqual(d);
    expect(back.edges.e1!.source).toMatchObject({ port: 'S' });
    expect(back.edges.e1!.target).toMatchObject({ port: 'N', portLocked: true });
  });

  it('rejects an invalid port', () => {
    const e = edgeOf(
      { nodeId: 'a', point: { x: 0, y: 0 }, port: 'NE' },
      { nodeId: 'b', point: { x: 0, y: 0 }, port: 'N' },
    );
    expect(() => deserialize(file(3, { nodes, edges: { e } }))).toThrow(
      /edges\["e"\]\.source\.port must be one of N, E, S, W/,
    );
  });

  it('rejects a non-boolean portLocked', () => {
    const e = edgeOf(
      { nodeId: 'a', point: { x: 0, y: 0 }, port: 'S', portLocked: 'yes' },
      { nodeId: 'b', point: { x: 0, y: 0 }, port: 'N' },
    );
    expect(() => deserialize(file(3, { nodes, edges: { e } }))).toThrow(
      /source\.portLocked must be true or false/,
    );
  });

  it('requires a port on a bound end in version 3', () => {
    const e = edgeOf(
      { nodeId: 'a', point: { x: 0, y: 0 } },
      { nodeId: 'b', point: { x: 0, y: 0 }, port: 'N' },
    );
    expect(() => deserialize(file(3, { nodes, edges: { e } }))).toThrow(
      /source\.port is required for an end bound to a node/,
    );
  });

  it('drops a port on an unbound end', () => {
    const e = edgeOf(
      { nodeId: null, point: { x: 1, y: 2 }, port: 'E', portLocked: true },
      { nodeId: 'b', point: { x: 0, y: 0 }, port: 'N' },
    );
    const d = deserialize(file(3, { nodes, edges: { e } }));
    expect(d.edges.e!.source).toEqual({ nodeId: null, point: { x: 1, y: 2 } });
  });

  it.each([1, 2])('migrates a version %i file: ports from the stored points', (version) => {
    const e = edgeOf(
      // Drawn from just below a (outside): nearest port S.
      { nodeId: 'a', point: { x: 30, y: 70 } },
      // Ends deep inside c: the port facing the other end (W).
      { nodeId: 'c', point: { x: 380, y: 210 } },
    );
    const d = deserialize(file(version, { nodes, edges: { e } }));
    expect(d.edges.e!.source).toEqual({ nodeId: 'a', point: { x: 30, y: 70 }, port: 'S' });
    expect(d.edges.e!.target).toEqual({ nodeId: 'c', point: { x: 380, y: 210 }, port: 'W' });
  });

  it('keeps a version 2 layout route that runs port to port, drops one that does not', () => {
    const route = [
      { x: 50, y: 60 },
      { x: 50, y: 200 },
    ];
    const fits = edgeOf(
      { nodeId: 'a', point: route[0] },
      { nodeId: 'b', point: route[1] },
      { waypoints: route, label: 'x', labelPos: { x: 50, y: 130 } },
    );
    const d1 = deserialize(file(2, { nodes, edges: { e: fits } }));
    expect(d1.edges.e!.waypoints).toEqual(route);
    expect(d1.edges.e!.source.port).toBe('S');
    expect(d1.edges.e!.target.port).toBe('N');
    expect(portPoint(d1.nodes.a!, 'S')).toEqual(route[0]);

    const offCenter = [
      { x: 20, y: 60 },
      { x: 20, y: 200 },
    ];
    const old = edgeOf(
      { nodeId: 'a', point: offCenter[0] },
      { nodeId: 'b', point: offCenter[1] },
      { waypoints: offCenter, label: 'x', labelPos: { x: 20, y: 130 } },
    );
    const d2 = deserialize(file(2, { nodes, edges: { e: old } }));
    expect(d2.edges.e!.waypoints).toEqual([]);
    expect(d2.edges.e!.labelPos).toBeUndefined();
  });
});
