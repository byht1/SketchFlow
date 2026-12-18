/**
 * Format pending strokes as one batch (Sketch mode's Format, or a recognition
 * delay in Instant mode). Pure: no React, no clock.
 *
 * Pipeline:
 * 1. Recognize every pending stroke on its own.
 * 2. Group closed outlines drawn with 2 to 4 strokes (`groupOutlines`): only
 *    strokes that are not a shape on their own take part; a joined loop counts
 *    when the recognizer reads it as a shape.
 * 3. Commit shapes first (single and grouped, in drawing order), so connectors
 *    drawn before their boxes still bind to them.
 * 4. Commit the other strokes in drawing order (lines, arrows, bent connectors,
 *    unknown → plain free strokes), arrowheads last.
 * 5. A lone arrowhead joins the nearest headless line of this batch whose end is
 *    within `COMBINE_DISTANCE` of its tip (`combineArrow` without the time
 *    window); otherwise it is read on its own (a connector between two nodes, or
 *    a free stroke).
 *
 * The colour of a pending stroke carries over to what it becomes.
 */
import type { Stroke } from '../input/types.ts';
import { distance } from '../geometry/index.ts';
import { pendingStrokes } from '../model/diagram.ts';
import { setStyle } from '../model/style.ts';
import type { Diagram, FreeStroke } from '../model/types.ts';
import { COMBINE_DISTANCE } from '../recognition/combine.ts';
import { groupOutlines } from '../recognition/group.ts';
import { labelOf } from '../recognition/label.ts';
import type { Recognition, Recognizer } from '../recognition/types.ts';
import { commitStroke, initialCommitState } from './commitStroke.ts';
import type { CommitResult, CommitState } from './commitStroke.ts';

export interface FormatUnit {
  /** The pending strokes this element came from, in drawing order. */
  strokeIds: string[];
  created: CommitResult['created'];
}

export interface FormatResult {
  /** `d` itself when nothing was pending. */
  diagram: Diagram;
  units: FormatUnit[];
}

type OpenLine = NonNullable<CommitState['lastLine']>;

/** A stored pending stroke as recognizer input (times 10 ms apart). */
export const pendingAsStroke = (s: FreeStroke): Stroke => ({
  id: s.id,
  points: s.points.map((p, i) => ({ x: p.x, y: p.y, t: i * 10 })),
});

const isShape = (r: Recognition): boolean => r.kind === 'shape' && labelOf(r) !== 'unknown';

const idsOf = (created: CommitResult['created']) => ({
  nodeIds: created.type === 'node' ? [created.id] : [],
  edgeIds: created.type === 'edge' ? [created.id] : [],
  strokeIds: created.type === 'free' ? [created.id] : [],
});

/** The headless line of this batch nearest to `tip` (within COMBINE_DISTANCE), if any. */
function nearestLine(d: Diagram, lines: readonly OpenLine[], tip: { x: number; y: number }) {
  let best: OpenLine | null = null;
  let bestGap = COMBINE_DISTANCE;
  for (const line of lines) {
    const edge = d.edges[line.edgeId];
    if (!edge || edge.directed) continue;
    const gap = Math.min(distance(tip, line.from), distance(tip, line.to));
    if (gap <= bestGap) {
      best = line;
      bestGap = gap;
    }
  }
  return best;
}

export function formatPending(d: Diagram, recognizer: Recognizer): FormatResult {
  const pending = pendingStrokes(d);
  if (pending.length === 0) return { diagram: d, units: [] };

  const strokes = pending.map(pendingAsStroke);
  const recs = strokes.map((s) => recognizer.recognize(s));
  const groups = groupOutlines(
    strokes,
    (i) => !isShape(recs[i]!),
    (joined) => {
      const r = recognizer.recognize(joined);
      return isShape(r) ? r : null;
    },
  );

  const freeStrokes = Object.fromEntries(
    Object.entries(d.freeStrokes).filter(([, s]) => s.pending !== true),
  );
  let diagram: Diagram = { ...d, freeStrokes };
  const units: FormatUnit[] = [];
  const openLines: OpenLine[] = [];

  const commit = (members: number[], stroke: Stroke, rec: Recognition, state: CommitState) => {
    const r = commitStroke(diagram, state, stroke, rec);
    diagram = r.diagram;
    const color = pending[members[0]!]!.style?.stroke;
    const ids = members.map((i) => pending[i]!.id);
    // A head joined to a line of this batch belongs to that line's unit.
    const joined = state.lastLine?.edgeId === r.created.id;
    const lineUnit = joined ? units.find((u) => u.created.id === r.created.id) : undefined;
    if (lineUnit) lineUnit.strokeIds.push(...ids);
    else units.push({ strokeIds: ids, created: r.created });
    if (color && !joined) diagram = setStyle(diagram, idsOf(r.created), { stroke: color });
    return r;
  };

  // 1. Shapes, single and grouped, in drawing order.
  const grouped = new Set(groups.flatMap((g) => g.members));
  const shapes = [
    ...recs.flatMap((rec, i) =>
      isShape(rec) ? [{ members: [i], stroke: strokes[i]!, recognition: rec }] : [],
    ),
    ...groups,
  ].sort((a, b) => Math.min(...a.members) - Math.min(...b.members));
  for (const s of shapes) commit(s.members, s.stroke, s.recognition, initialCommitState);

  // 2. Everything else in drawing order, arrowheads last.
  const rest = recs.flatMap((rec, i) => (isShape(rec) || grouped.has(i) ? [] : [i]));
  const heads = rest.filter((i) => recs[i]!.kind === 'arrowhead');
  for (const i of rest) {
    if (recs[i]!.kind === 'arrowhead') continue;
    const r = commit([i], strokes[i]!, recs[i]!, initialCommitState);
    if (r.state.lastLine) openLines.push(r.state.lastLine);
  }
  for (const i of heads) {
    const rec = recs[i] as Extract<Recognition, { kind: 'arrowhead' }>;
    const line = nearestLine(diagram, openLines, rec.tip);
    const time = strokes[i]!.points[0]?.t ?? 0;
    const state: CommitState = { lastLine: line ? { ...line, time } : null };
    const r = commit([i], strokes[i]!, rec, state);
    if (line && r.created.id === line.edgeId) openLines.splice(openLines.indexOf(line), 1);
  }
  return { diagram, units };
}
