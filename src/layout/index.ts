/**
 * Layout: Diagram → laid-out Diagram via ELK `layered` (see elkGraph.ts for the
 * mapping and options, engine.ts for where ELK runs).
 */
import type { Diagram } from '../model/types.ts';
import { fromElkResult, toElkGraph } from './elkGraph.ts';
import { runElk } from './engine.ts';

export {
  fromElkResult,
  isGraphEdge,
  labelId,
  layoutOptions,
  modelOrder,
  toElkGraph,
} from './elkGraph.ts';
export type { ElkGraphOptions } from './elkGraph.ts';
export {
  GRID,
  STANDARD_SIZE,
  labelInnerWidth,
  labelMaxLines,
  labelWidth,
  nodeSizes,
  ownHeight,
  ownWidth,
} from './sizing.ts';
export type { Size } from './sizing.ts';

/**
 * Lay out the whole graph: uniform node sizes, layered placement in
 * `d.settings.direction`, orthogonal edge routes. A diagram without nodes is
 * returned as is (same object).
 */
export async function layoutDiagram(d: Diagram): Promise<Diagram> {
  if (Object.keys(d.nodes).length === 0) return d;
  const result = await runElk(toElkGraph(d));
  return fromElkResult(d, result);
}
