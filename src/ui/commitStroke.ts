/**
 * Applies one recognized stroke to the diagram. Pure: no React, no clock
 * (time comes from the stroke's own timestamps).
 */
import { smoothPoints } from '../input/helpers.ts';
import type { Stroke } from '../input/types.ts';
import { distance, pathLength } from '../geometry/index.ts';
import type { Vec } from '../geometry/types.ts';
import { attachEnd, bindEdge, findBindTarget, rebindEdge } from '../model/binding.ts';
import { containsPoint } from '../model/shapeGeometry.ts';
import {
  addEdge,
  addFreeStroke,
  addNode,
  convertLineToArrow,
  createEdge,
  createFreeStroke,
  createNode,
} from '../model/diagram.ts';
import type { Diagram, DiagramEdge, DiagramNode } from '../model/types.ts';
import { combineArrow } from '../recognition/combine.ts';
import type { RecentLine } from '../recognition/combine.ts';
import { THRESHOLDS } from '../recognition/heuristic.ts';
import { labelOf } from '../recognition/label.ts';
import type { Recognition } from '../recognition/types.ts';

export interface CommitState {
  /**
   * The last committed line, a candidate for a two-stroke arrow. `keepBinding`:
   * its ends are already bound as final (a bent connector), so adding the head
   * only turns it around instead of binding it again.
   */
  lastLine: (RecentLine & { edgeId: string; keepBinding?: boolean }) | null;
}

export const initialCommitState: CommitState = { lastLine: null };

export interface CommitResult {
  diagram: Diagram;
  state: CommitState;
  created: { type: 'node' | 'edge' | 'free'; id: string };
}

const endTime = (stroke: Stroke): number => stroke.points[stroke.points.length - 1]?.t ?? 0;

function asFreeStroke(diagram: Diagram, stroke: Stroke): CommitResult {
  const points = smoothPoints(smoothPoints(stroke.points)).map(({ x, y }) => ({ x, y }));
  const free = createFreeStroke(points);
  return {
    diagram: addFreeStroke(diagram, free),
    state: { lastLine: null },
    created: { type: 'free', id: free.id },
  };
}

type PathRecognition = Extract<Recognition, { kind: 'path' }>;

/** What a `path` recognition becomes in diagram `d` (see `resolvePath`). */
export type PathOutcome =
  | { type: 'connector'; sourceId: string; targetId: string; directed: boolean }
  | { type: 'arrow' }
  | { type: 'line' }
  | { type: 'free' };

/**
 * Policy for a bent / curved open stroke (`path`), which needs node context:
 *
 * 1. Its start binds to node A and its end to a different node B (the usual
 *    binding rule, `findBindTarget`): an edge A → B, directed when it has a head
 *    (one or two barbs). The hand path is dropped; the port router draws it.
 * 2. Both ends on the same node (or the end only near the start's node): no
 *    self-loops in v1, so it is not a connector.
 * 3. Otherwise only a nearly straight shaft keeps a straight reading: a full head
 *    → an arrow from start to tip, no head → a line (ends bind as usual). A bent
 *    stroke that does not connect two nodes stays a free stroke: a curved doodle
 *    must not turn into a misleading straight arrow. A one-barb head is accepted
 *    only in case 1.
 */
export function resolvePath(d: Diagram, rec: PathRecognition): PathOutcome {
  const sourceId = findBindTarget(d, rec.from);
  const endId = findBindTarget(d, rec.to);
  if (sourceId && endId && endId !== sourceId) {
    return { type: 'connector', sourceId, targetId: endId, directed: rec.barbs > 0 };
  }
  if (rec.barbs === 2 && rec.straightness >= THRESHOLDS.shaftStraightness) return { type: 'arrow' };
  if (rec.barbs === 0 && rec.straightness >= THRESHOLDS.lineStraightness) return { type: 'line' };
  return { type: 'free' };
}

/** Does `rec` become a diagram element (not a free stroke) in `d`? */
export function becomesElement(d: Diagram, rec: Recognition): boolean {
  if (labelOf(rec) === 'unknown') return false;
  return rec.kind !== 'path' || resolvePath(d, rec).type !== 'free';
}

/**
 * The point where the shaft `points` (from the end at index 0 inward) last lies
 * outside `node`: tells from which side the stroke enters the node.
 */
function approachPoint(node: DiagramNode, points: readonly Vec[]): Vec | null {
  for (const p of points) if (!containsPoint(node, p)) return p;
  return null;
}

function connectorEdge(
  d: Diagram,
  rec: PathRecognition,
  sourceId: string,
  targetId: string,
  directed: boolean,
): DiagramEdge {
  const edge = createEdge(rec.from, rec.to, directed);
  const source = d.nodes[sourceId]!;
  const target = d.nodes[targetId]!;
  // An end inside its node takes the port on the side the shaft comes in from.
  const srcOther = approachPoint(source, rec.points) ?? rec.to;
  const tgtOther = approachPoint(target, [...rec.points].reverse()) ?? rec.from;
  return {
    ...edge,
    source: attachEnd(edge.source, source, srcOther),
    target: attachEnd(edge.target, target, tgtOther),
  };
}

/** The raw stroke as a headless `path` (for strokes recognized as something else). */
function strokeAsPath(stroke: Stroke): PathRecognition | null {
  const points = stroke.points.map(({ x, y }) => ({ x, y }));
  const from = points[0];
  const to = points[points.length - 1];
  if (!from || !to) return null;
  const length = pathLength(points);
  return {
    kind: 'path',
    from,
    to,
    barbs: 0,
    straightness: length > 0 ? distance(from, to) / length : 0,
    points,
    confidence: 1,
  };
}

function commitConnector(
  diagram: Diagram,
  stroke: Stroke,
  rec: PathRecognition,
  outcome: Extract<PathOutcome, { type: 'connector' }>,
): CommitResult {
  const edge = connectorEdge(diagram, rec, outcome.sourceId, outcome.targetId, outcome.directed);
  // A headless connector may still get a "V" drawn at one of its ends.
  const lastLine = outcome.directed
    ? null
    : { from: rec.from, to: rec.to, time: endTime(stroke), edgeId: edge.id, keepBinding: true };
  return {
    diagram: addEdge(diagram, edge),
    state: { lastLine },
    created: { type: 'edge', id: edge.id },
  };
}

export function commitStroke(
  diagram: Diagram,
  state: CommitState,
  stroke: Stroke,
  recognition: Recognition,
): CommitResult {
  if (labelOf(recognition) === 'unknown') return asFreeStroke(diagram, stroke);

  switch (recognition.kind) {
    case 'shape': {
      const node = createNode(recognition.shape, recognition.bounds);
      return {
        diagram: addNode(diagram, node),
        state: { lastLine: null },
        created: { type: 'node', id: node.id },
      };
    }
    case 'line':
    case 'arrow': {
      const directed = recognition.kind === 'arrow';
      // Ends that start or finish at a shape bind to it: the edge becomes a connection.
      const edge = bindEdge(diagram, createEdge(recognition.from, recognition.to, directed));
      const lastLine = directed
        ? null
        : { from: recognition.from, to: recognition.to, time: endTime(stroke), edgeId: edge.id };
      return {
        diagram: addEdge(diagram, edge),
        state: { lastLine },
        created: { type: 'edge', id: edge.id },
      };
    }
    case 'path': {
      const outcome = resolvePath(diagram, recognition);
      if (outcome.type === 'free') return asFreeStroke(diagram, stroke);
      if (outcome.type !== 'connector') {
        return commitStroke(diagram, state, stroke, {
          kind: outcome.type,
          from: recognition.from,
          to: recognition.to,
          confidence: recognition.confidence,
        });
      }
      return commitConnector(diagram, stroke, recognition, outcome);
    }
    case 'arrowhead': {
      const line = state.lastLine;
      const startTime = stroke.points[0]?.t ?? 0;
      const arrow =
        line && diagram.edges[line.edgeId] ? combineArrow(line, recognition, startTime) : null;
      if (!line || !arrow) {
        // A big "V" / "L" whose two ends sit on two different nodes is a connector.
        const asPath = strokeAsPath(stroke);
        const outcome = asPath ? resolvePath(diagram, asPath) : null;
        return asPath && outcome?.type === 'connector'
          ? commitConnector(diagram, stroke, asPath, outcome)
          : asFreeStroke(diagram, stroke);
      }
      const converted = convertLineToArrow(diagram, line.edgeId, arrow.from, arrow.to);
      return {
        diagram: line.keepBinding ? converted : rebindEdge(converted, line.edgeId),
        state: { lastLine: null },
        created: { type: 'edge', id: line.edgeId },
      };
    }
    default:
      return asFreeStroke(diagram, stroke);
  }
}
