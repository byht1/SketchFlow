/**
 * "My colors": colours the user made in the picker, most recent first, kept in
 * localStorage so they are there in every diagram. Pure list operations plus
 * the storage text format (a JSON array of stored colours).
 */
import { parseHexColor } from '../model/color.ts';

/** localStorage key of the list (separate from the diagram autosave). */
export const MY_COLORS_KEY = 'sketchflow:my-colors';

/** At most this many colours are kept; the oldest drop off. */
export const MAX_MY_COLORS = 16;

/** `color` first, without an older copy of it, capped at `max`. */
export function addMyColor(
  list: readonly string[],
  color: string,
  max = MAX_MY_COLORS,
): readonly string[] {
  const c = parseHexColor(color);
  if (!c) return list;
  if (list[0] === c) return list;
  return [c, ...list.filter((x) => x !== c)].slice(0, max);
}

/** The list without `color` (the same list if it is not there). */
export function removeMyColor(list: readonly string[], color: string): readonly string[] {
  return list.includes(color) ? list.filter((x) => x !== color) : list;
}

/** The stored list; anything invalid is dropped, a broken value gives []. */
export function parseMyColors(text: string | null): readonly string[] {
  if (!text) return [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  let out: readonly string[] = [];
  for (const v of [...data].reverse()) {
    const c = parseHexColor(v);
    if (c) out = addMyColor(out, c);
  }
  return out;
}

export const serializeMyColors = (list: readonly string[]): string => JSON.stringify(list);
