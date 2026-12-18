/**
 * The landing page's before → after sample: a small flowchart as a user might
 * sketch it (uneven sizes, crooked placement). The "after" side is this very
 * diagram run through the editor's own layout (see sampleLayout.ts).
 */
import type { Port } from '../model/ports.ts';
import type { Diagram, DiagramEdge, DiagramNode } from '../model/types.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { Language } from '../ui/i18n.ts';
import { landingText } from './i18n.ts';

export interface SampleLabels {
  idea: string;
  sketch: string;
  check: string;
  label: string;
  align: string;
  yes: string;
  no: string;
}

/** The laid-out sample per language (computed at build time, see sampleLayout.ts). */
export type AlignedSamples = Record<Language, Diagram>;

export const sampleLabels = (lang: Language): SampleLabels => ({
  idea: landingText(lang, 'sampleIdea'),
  sketch: landingText(lang, 'sampleSketch'),
  check: landingText(lang, 'sampleCheck'),
  label: landingText(lang, 'sampleLabel'),
  align: landingText(lang, 'sampleAlign'),
  yes: landingText(lang, 'sampleYes'),
  no: landingText(lang, 'sampleNo'),
});

const node = (
  id: string,
  shape: ShapeKind,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
): DiagramNode => ({ id, shape, bounds: { x, y, width, height }, label });

const edge = (
  id: string,
  source: string,
  sourcePort: Port,
  target: string,
  targetPort: Port,
  label = '',
): DiagramEdge => ({
  id,
  source: { nodeId: source, point: { x: 0, y: 0 }, port: sourcePort },
  target: { nodeId: target, point: { x: 0, y: 0 }, port: targetPort },
  directed: true,
  waypoints: [],
  label,
});

/**
 * The hand-drawn sample: idea → sketch → clear? → (yes) align, (no) add labels.
 * Four layers, two wide: both pictures come out roughly square.
 */
export function sketchDiagram(labels: SampleLabels): Diagram {
  const nodes = [
    node('idea', 'ellipse', 20, 22, 122, 58, labels.idea),
    node('sketch', 'rectangle', 214, 44, 146, 64, labels.sketch),
    node('check', 'diamond', 70, 152, 152, 98, labels.check),
    node('label', 'rectangle', 282, 214, 130, 58, labels.label),
    node('align', 'rectangle', 36, 318, 134, 62, labels.align),
  ];
  const edges = [
    // Ports as a pencil would snap them; Align re-picks them (none is locked).
    edge('e1', 'idea', 'E', 'sketch', 'W'),
    edge('e2', 'sketch', 'S', 'check', 'N'),
    edge('e3', 'check', 'S', 'align', 'N', labels.yes),
    edge('e4', 'check', 'E', 'label', 'W', labels.no),
  ];
  return {
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
    edges: Object.fromEntries(edges.map((e) => [e.id, e])),
    freeStrokes: {},
    texts: {},
    settings: { direction: 'DOWN', autoLayout: false },
  };
}
