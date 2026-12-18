/**
 * Multi-stroke outlines: a closed shape drawn with 2 to 4 strokes (a rectangle
 * as two "L"s or four lines, an ellipse as two arcs, a diamond as two "V"s).
 * Pure geometry; the caller decides what a joined stroke is (see `groupOutlines`).
 */
import { distance } from '../geometry/index.ts';
import type { Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';

/** Max gap (px) between the ends of two strokes that continue one outline. */
export const JOIN_DISTANCE = 28;
/** Most strokes one outline may be drawn with. */
export const MAX_OUTLINE_STROKES = 4;

/** One stroke of a chain, walked forward or backward. */
export interface ChainPart {
  index: number;
  reversed: boolean;
}

export interface OutlineGroup<R> {
  /** Indexes into the input strokes, in chain order. */
  members: number[];
  /** The joined, closed stroke. */
  stroke: Stroke;
  recognition: R;
}

const first = (s: Stroke): Vec => s.points[0]!;
const last = (s: Stroke): Vec => s.points[s.points.length - 1]!;

/**
 * The strokes of `chain` joined end to end into one stroke (each walked in its
 * chain direction). With `close`, the first point is repeated at the end. Times
 * are renumbered 10 ms apart, so the joined stroke is a valid recognizer input.
 */
export function joinStrokes(
  strokes: readonly Stroke[],
  chain: readonly ChainPart[],
  close: boolean,
): Stroke {
  const pts: Vec[] = [];
  for (const { index, reversed } of chain) {
    const s = strokes[index]!.points;
    pts.push(...(reversed ? [...s].reverse() : s));
  }
  if (close && pts.length > 0) pts.push(pts[0]!);
  const t0 = strokes[chain[0]?.index ?? 0]?.points[0]?.t ?? 0;
  return {
    id: chain.map((c) => strokes[c.index]!.id).join('+'),
    points: pts.map((p, i) => ({ x: p.x, y: p.y, t: t0 + i * 10 })),
  };
}

/**
 * Find closed outlines among `strokes` (in drawing order). Only strokes for which
 * `candidate(i)` holds take part (for example: not already a shape on their own).
 *
 * From each unused candidate, in drawing order, a chain grows at its free end:
 * the next stroke is an unused candidate with an end within `JOIN_DISTANCE` of
 * the chain's end (nearest first; walked backward when its far end is the near
 * one). Once 2 or more strokes close the loop (the chain's end within
 * `JOIN_DISTANCE` of its start), `recognize` gets the joined closed stroke; the
 * first chain it accepts (non-null) becomes a group. Each stroke joins at most
 * one group. Separate shapes close together stay apart because a chain always
 * takes the nearest end and must close on itself.
 */
export function groupOutlines<R>(
  strokes: readonly Stroke[],
  candidate: (index: number) => boolean,
  recognize: (joined: Stroke) => R | null,
): OutlineGroup<R>[] {
  const usable = strokes.map((s, i) => s.points.length >= 2 && candidate(i));
  const used = new Set<number>();
  const groups: OutlineGroup<R>[] = [];

  const search = (chain: ChainPart[]): OutlineGroup<R> | null => {
    const head = chain[0]!;
    const tailPart = chain[chain.length - 1]!;
    const start = head.reversed ? last(strokes[head.index]!) : first(strokes[head.index]!);
    const tail = tailPart.reversed
      ? first(strokes[tailPart.index]!)
      : last(strokes[tailPart.index]!);
    if (chain.length >= 2 && distance(tail, start) <= JOIN_DISTANCE) {
      const joined = joinStrokes(strokes, chain, true);
      const recognition = recognize(joined);
      if (recognition !== null)
        return { members: chain.map((c) => c.index), stroke: joined, recognition };
    }
    if (chain.length >= MAX_OUTLINE_STROKES) return null;
    const inChain = new Set(chain.map((c) => c.index));
    const options: (ChainPart & { gap: number })[] = [];
    strokes.forEach((s, j) => {
      if (!usable[j] || used.has(j) || inChain.has(j)) return;
      const toStart = distance(tail, first(s));
      const toEnd = distance(tail, last(s));
      const gap = Math.min(toStart, toEnd);
      if (gap <= JOIN_DISTANCE) options.push({ index: j, reversed: toEnd < toStart, gap });
    });
    options.sort((a, b) => a.gap - b.gap || a.index - b.index);
    for (const { index, reversed } of options) {
      const found = search([...chain, { index, reversed }]);
      if (found) return found;
    }
    return null;
  };

  strokes.forEach((_, i) => {
    if (!usable[i] || used.has(i)) return;
    const found = search([{ index: i, reversed: false }]);
    if (!found) return;
    for (const m of found.members) used.add(m);
    groups.push(found);
  });
  return groups;
}
