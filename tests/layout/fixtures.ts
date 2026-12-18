import type { Vec } from '../../src/geometry';
import { emptyDiagram } from '../../src/model';
import type { Diagram, DiagramEdge, DiagramNode, LayoutDirection } from '../../src/model';
import type { ShapeKind } from '../../src/recognition';

export const node = (
  id: string,
  shape: ShapeKind,
  x: number,
  y: number,
  width = 110,
  height = 70,
  label = '',
): DiagramNode => ({ id, shape, bounds: { x, y, width, height }, label });

export const edge = (
  id: string,
  source: string | null,
  target: string | null,
  sourcePt: Vec = { x: 0, y: 0 },
  targetPt: Vec = { x: 0, y: 0 },
): DiagramEdge => ({
  id,
  source: { nodeId: source, point: sourcePt },
  target: { nodeId: target, point: targetPt },
  directed: true,
  waypoints: [],
  label: '',
});

export function diagram(
  nodes: DiagramNode[],
  edges: DiagramEdge[] = [],
  direction: LayoutDirection = 'DOWN',
): Diagram {
  return {
    ...emptyDiagram(),
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
    edges: Object.fromEntries(edges.map((e) => [e.id, e])),
    settings: { direction, autoLayout: false },
  };
}

/**
 * The success-criterion sketch: 6 roughly drawn shapes (uneven sizes, rough
 * positions) and 7 arrows, a planar DAG.
 */
export function sixBySeven(direction: LayoutDirection = 'DOWN'): Diagram {
  return diagram(
    [
      node('start', 'ellipse', 104, 96, 118, 64),
      node('input', 'rectangle', 92, 230, 150, 58),
      node('check', 'diamond', 110, 370, 104, 90),
      node('fix', 'rectangle', 330, 380, 132, 72),
      node('save', 'rectangle', 98, 530, 141, 66),
      node('end', 'ellipse', 120, 670, 96, 70),
    ],
    [
      edge('e1', 'start', 'input'),
      edge('e2', 'input', 'check'),
      edge('e3', 'check', 'fix'),
      edge('e4', 'check', 'save'),
      edge('e5', 'fix', 'save'),
      edge('e6', 'save', 'end'),
      edge('e7', 'fix', 'end'),
    ],
    direction,
  );
}
