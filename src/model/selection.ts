/** A set of diagram elements, e.g. the current selection or a delete request. */
import type { Diagram } from './types.ts';

export interface ElementIds {
  nodeIds: string[];
  edgeIds: string[];
  strokeIds: string[];
}

export type ElementType = 'node' | 'edge' | 'free';

/** One element of the diagram, e.g. the result of a hit test. */
export interface ElementRef {
  type: ElementType;
  id: string;
}

export const emptySelection: ElementIds = Object.freeze({
  nodeIds: [],
  edgeIds: [],
  strokeIds: [],
}) as ElementIds;

const keyOf = (type: ElementType): keyof ElementIds =>
  type === 'node' ? 'nodeIds' : type === 'edge' ? 'edgeIds' : 'strokeIds';

export const isSelectionEmpty = (s: ElementIds): boolean =>
  s.nodeIds.length + s.edgeIds.length + s.strokeIds.length === 0;

export const isSelected = (s: ElementIds, ref: ElementRef): boolean =>
  s[keyOf(ref.type)].includes(ref.id);

export const selectOnly = (ref: ElementRef): ElementIds => ({
  ...emptySelection,
  [keyOf(ref.type)]: [ref.id],
});

/** Add or remove one element. */
export function toggleSelected(s: ElementIds, ref: ElementRef): ElementIds {
  const key = keyOf(ref.type);
  const ids = s[key];
  return {
    ...s,
    [key]: ids.includes(ref.id) ? ids.filter((id) => id !== ref.id) : [...ids, ref.id],
  };
}

/**
 * Click semantics: click selects only the hit element; Shift+click toggles it;
 * click on empty canvas clears; Shift+click on empty canvas keeps the selection.
 */
export function selectionAfterClick(
  s: ElementIds,
  hit: ElementRef | null,
  shift: boolean,
): ElementIds {
  if (!hit) return shift ? s : emptySelection;
  return shift ? toggleSelected(s, hit) : selectOnly(hit);
}

/** Drop ids that are not in `d` (e.g. after undo or delete). Same object if nothing changed. */
export function pruneSelection(d: Diagram, s: ElementIds): ElementIds {
  const nodeIds = s.nodeIds.filter((id) => id in d.nodes);
  const edgeIds = s.edgeIds.filter((id) => id in d.edges);
  const strokeIds = s.strokeIds.filter((id) => id in d.freeStrokes);
  const same =
    nodeIds.length === s.nodeIds.length &&
    edgeIds.length === s.edgeIds.length &&
    strokeIds.length === s.strokeIds.length;
  return same ? s : { nodeIds, edgeIds, strokeIds };
}
