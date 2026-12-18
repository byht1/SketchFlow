/**
 * Applies one recognized stroke to the diagram. Pure: no React, no clock
 * (time comes from the stroke's own timestamps).
 */
import { smoothPoints } from '../input/helpers.ts';
import type { Stroke } from '../input/types.ts';
import { bindEdge, rebindEdge } from '../model/binding.ts';
import {
  addEdge,
  addFreeStroke,
  addNode,
  convertLineToArrow,
  createEdge,
  createFreeStroke,
  createNode,
} from '../model/diagram.ts';
import type { Diagram } from '../model/types.ts';
import { combineArrow } from '../recognition/combine.ts';
import type { RecentLine } from '../recognition/combine.ts';
import { labelOf } from '../recognition/label.ts';
import type { Recognition } from '../recognition/types.ts';

export interface CommitState {
  /** The last committed line, a candidate for a two-stroke arrow. */
  lastLine: (RecentLine & { edgeId: string }) | null;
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
    case 'arrowhead': {
      const line = state.lastLine;
      const startTime = stroke.points[0]?.t ?? 0;
      const arrow =
        line && diagram.edges[line.edgeId] ? combineArrow(line, recognition, startTime) : null;
      if (!line || !arrow) return asFreeStroke(diagram, stroke);
      return {
        diagram: rebindEdge(
          convertLineToArrow(diagram, line.edgeId, arrow.from, arrow.to),
          line.edgeId,
        ),
        state: { lastLine: null },
        created: { type: 'edge', id: line.edgeId },
      };
    }
    default:
      return asFreeStroke(diagram, stroke);
  }
}
