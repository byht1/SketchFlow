/** A set of diagram elements, e.g. the current selection or a delete request. */
import type { Diagram } from './types.ts';

export interface ElementIds {
  nodeIds: string[];
  edgeIds: string[];
  strokeIds: string[];
  textIds: string[];
}

/** 'free' is a free stroke, 'text' a free text. */
export type ElementType = 'node' | 'edge' | 'free' | 'text';

/** One element of the diagram, e.g. the result of a hit test. */
export interface ElementRef {
  type: ElementType;
  id: string;
}

export const emptySelection: ElementIds = Object.freeze({
  nodeIds: [],
  edgeIds: [],
  strokeIds: [],
  textIds: [],
}) as ElementIds;

const KEYS: Record<ElementType, keyof ElementIds> = {
  node: 'nodeIds',
  edge: 'edgeIds',
  free: 'strokeIds',
  text: 'textIds',
};
const keyOf = (type: ElementType): keyof ElementIds => KEYS[type];

export const isSelectionEmpty = (s: ElementIds): boolean =>
  s.nodeIds.length + s.edgeIds.length + s.strokeIds.length + s.textIds.length === 0;

/** Every element of `ids` as a list of refs. */
export const refsOf = (ids: ElementIds): ElementRef[] =>
  (Object.keys(KEYS) as ElementType[]).flatMap((type) =>
    ids[KEYS[type]].map((id) => ({ type, id })),
  );

/** The union of two selections (ids of `b` not in `a` are appended). */
export function mergeSelection(a: ElementIds, b: ElementIds): ElementIds {
  const join = (x: string[], y: string[]) => [...x, ...y.filter((id) => !x.includes(id))];
  return {
    nodeIds: join(a.nodeIds, b.nodeIds),
    edgeIds: join(a.edgeIds, b.edgeIds),
    strokeIds: join(a.strokeIds, b.strokeIds),
    textIds: join(a.textIds, b.textIds),
  };
}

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
  const textIds = s.textIds.filter((id) => id in d.texts);
  const same =
    nodeIds.length === s.nodeIds.length &&
    edgeIds.length === s.edgeIds.length &&
    strokeIds.length === s.strokeIds.length &&
    textIds.length === s.textIds.length;
  return same ? s : { nodeIds, edgeIds, strokeIds, textIds };
}
