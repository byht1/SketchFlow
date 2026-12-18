/**
 * Generated connector scenes (`tests/fixtures/scenes/*.json`, `npm run fixtures`):
 * nodes plus one or two strokes, run through the recognizer and `commitStroke`
 * like the app does. Bent / curved connectors between two nodes become one edge,
 * port to port; scribbles, zig-zags, waves, spirals, loops and same-node strokes
 * stay free strokes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { addNode, emptyDiagram } from '../../src/model';
import type { Diagram, ShapeKind } from '../../src/model';
import { HeuristicRecognizer } from '../../src/recognition';
import { commitStroke, initialCommitState } from '../../src/ui/commitStroke';
import type { CommitState } from '../../src/ui/commitStroke';

interface Scene {
  id: string;
  note: string;
  nodes: Array<{
    id: string;
    shape: ShapeKind;
    bounds: { x: number; y: number; width: number; height: number };
  }>;
  strokes: Stroke[];
  expect:
    | {
        type: 'edge';
        source: string;
        target: string;
        directed: boolean;
        sourcePort: string;
        targetPort: string;
      }
    | { type: 'free' };
}

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'scenes');
const scenes: Scene[] = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { scenes: Scene[] }).scenes);

const recognizer = new HeuristicRecognizer();

export function runScene(scene: Scene): Diagram {
  let d = scene.nodes.reduce((acc, n) => addNode(acc, { ...n, label: '' }), emptyDiagram());
  let state: CommitState = initialCommitState;
  for (const stroke of scene.strokes) {
    const r = commitStroke(d, state, stroke, recognizer.recognize(stroke));
    d = r.diagram;
    state = r.state;
  }
  return d;
}

/**
 * How a scene came out. `ok`: nodes and direction as expected. `miss`: the
 * connector was not (fully) recognized: a free stroke, or an undirected edge where
 * a head was drawn; the safe failure, counted in the accuracy. `wrong`: an edge that
 * should not exist, or between the wrong nodes, or pointing the wrong way; never
 * allowed. Ports are compared separately (`portsMatch`): a connector that came out
 * nearly straight is read as a straight line / arrow, whose ports face the other end
 * instead of the side the stroke enters from.
 */
function check(scene: Scene): { verdict: 'ok' | 'miss' | 'wrong'; detail: string } {
  const d = runScene(scene);
  const edges = Object.values(d.edges);
  const free = Object.keys(d.freeStrokes).length;
  if (scene.expect.type === 'free') {
    return edges.length === 0
      ? { verdict: 'ok', detail: '' }
      : { verdict: 'wrong', detail: `edge created (${edges.length})` };
  }
  if (edges.length === 0) return { verdict: 'miss', detail: `free strokes=${free}` };
  if (edges.length !== 1) return { verdict: 'wrong', detail: `edges=${edges.length}` };
  const e = edges[0]!;
  const x = scene.expect;
  const got = `${e.source.nodeId}->${e.target.nodeId} directed=${e.directed}`;
  const want = `${x.source}->${x.target} directed=${x.directed}`;
  if (got === want && free === 0) return { verdict: 'ok', detail: '' };
  const sameEnds =
    (e.source.nodeId === x.source && e.target.nodeId === x.target) ||
    (!e.directed && e.source.nodeId === x.target && e.target.nodeId === x.source);
  const lostHead = x.directed && !e.directed && sameEnds;
  return { verdict: lostHead ? 'miss' : 'wrong', detail: `got ${got}, want ${want}, free=${free}` };
}

function portsMatch(scene: Scene): boolean {
  if (scene.expect.type !== 'edge') return true;
  const e = Object.values(runScene(scene).edges)[0];
  return e?.source.port === scene.expect.sourcePort && e.target.port === scene.expect.targetPort;
}

describe('connector scenes', () => {
  it('are present', () => {
    expect(scenes.length).toBeGreaterThanOrEqual(100);
    expect(scenes.some((s) => s.strokes.length === 2)).toBe(true);
    expect(scenes.some((s) => s.expect.type === 'free')).toBe(true);
  });

  const groups = new Map<string, { ok: number; total: number; misses: string[] }>();
  const ports = { ok: 0, total: 0, misses: [] as string[] };
  for (const scene of scenes) {
    it(`${scene.id} (${scene.note})`, () => {
      const { verdict, detail } = check(scene);
      const group = scene.id.replace(/-\d+$/, '');
      const g = groups.get(group) ?? { ok: 0, total: 0, misses: [] };
      g.total++;
      if (verdict === 'ok') g.ok++;
      else g.misses.push(`${scene.id}[${scene.note}] ${verdict}: ${detail}`);
      groups.set(group, g);
      if (verdict === 'ok' && scene.expect.type === 'edge') {
        ports.total++;
        if (portsMatch(scene)) ports.ok++;
        else ports.misses.push(scene.id);
      }
      // Misses only lower the accuracy (checked below); a wrong edge always fails.
      expect(verdict === 'wrong' ? detail : null).toBeNull();
    });
  }

  it('reports accuracy per group', () => {
    const lines = [...groups].map(
      ([k, g]) =>
        `${k.padEnd(18)} ${g.ok}/${g.total} (${((100 * g.ok) / g.total).toFixed(1)}%)` +
        (g.misses.length ? `\n  ${g.misses.join('\n  ')}` : ''),
    );
    const portPct = (100 * ports.ok) / Math.max(1, ports.total);
    lines.push(
      `ports              ${ports.ok}/${ports.total} (${portPct.toFixed(1)}%) ${ports.misses.join(' ')}`,
    );
    console.log(`Connector scenes:\n${lines.join('\n')}`);
    for (const [k, g] of groups) expect((100 * g.ok) / g.total, k).toBeGreaterThanOrEqual(95);
    expect(portPct, 'ports').toBeGreaterThanOrEqual(90);
  });
});
