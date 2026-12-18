/**
 * Text metrics shared by layout (node and label sizes), rendering and export.
 *
 * Pure by default: widths come from a per-character estimate, so Node and tests
 * get stable numbers. The browser may install a real measurer (canvas
 * `measureText`, see `installCanvasTextMeasurer`); everything else stays the same.
 */

export const FONT_FAMILY =
  "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
/** Node label font size (px). */
export const FONT_SIZE = 14;
/** Edge label font size (px). */
export const EDGE_FONT_SIZE = 13;
/** Line height of node labels (px). */
export const LINE_HEIGHT = 18;
/** Estimated text width at FONT_SIZE (px per character). */
export const CHAR_WIDTH = 7.5;
/** Horizontal padding inside the edge label halo (px, each side). */
export const EDGE_LABEL_PAD_X = 6;
/** Height of the edge label halo (px). */
export const EDGE_LABEL_HEIGHT = 20;

export type TextMeasurer = (text: string, fontSize: number) => number;

let measurer: TextMeasurer | null = null;

/** Install (or with null, remove) a real text measurer. */
export function setTextMeasurer(m: TextMeasurer | null): void {
  measurer = m;
}

export const estimateTextWidth = (text: string, fontSize = FONT_SIZE): number =>
  text.length * CHAR_WIDTH * (fontSize / FONT_SIZE);

/** Width of one line of text (px). */
export const textWidth = (text: string, fontSize = FONT_SIZE): number =>
  measurer ? measurer(text, fontSize) : estimateTextWidth(text, fontSize);

/** Split `word` into pieces no wider than `maxWidth` (at least one character each). */
function breakWord(word: string, maxWidth: number, fontSize: number): string[] {
  const parts: string[] = [];
  let cur = '';
  for (const ch of word) {
    if (cur !== '' && textWidth(cur + ch, fontSize) > maxWidth) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur !== '') parts.push(cur);
  return parts;
}

/**
 * Greedy word wrap. Explicit line breaks are kept; a word wider than `maxWidth`
 * is broken between characters. Returns [] for blank text.
 */
export function wrapText(text: string, maxWidth: number, fontSize = FONT_SIZE): string[] {
  if (text.trim() === '') return [];
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter((w) => w !== '');
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line === '' ? word : `${line} ${word}`;
      if (textWidth(candidate, fontSize) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line !== '') lines.push(line);
      const pieces = breakWord(word, maxWidth, fontSize);
      line = pieces.pop() ?? '';
      lines.push(...pieces);
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Keep at most `maxLines` lines; if text was cut, end the last kept line with an
 * ellipsis that still fits `maxWidth`.
 */
export function clipLines(
  lines: readonly string[],
  maxLines: number,
  maxWidth: number,
  fontSize = FONT_SIZE,
): string[] {
  const keep = Math.max(1, Math.floor(maxLines));
  if (lines.length <= keep) return [...lines];
  const out = lines.slice(0, keep);
  let last = out[keep - 1]!.trimEnd();
  while (last !== '' && textWidth(`${last}…`, fontSize) > maxWidth) last = last.slice(0, -1);
  out[keep - 1] = `${last.trimEnd()}…`;
  return out;
}

/** Size of the halo box around an edge label (single line). */
export function edgeLabelSize(label: string): { width: number; height: number } {
  return {
    width: Math.ceil(textWidth(label, EDGE_FONT_SIZE) + 2 * EDGE_LABEL_PAD_X),
    height: EDGE_LABEL_HEIGHT,
  };
}

/**
 * Browser only: measure text with a canvas 2D context (cached per text and size).
 * Returns false where no canvas is available, leaving the estimate in place.
 */
export function installCanvasTextMeasurer(): boolean {
  if (typeof document === 'undefined') return false;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return false;
  const cache = new Map<string, number>();
  setTextMeasurer((text, fontSize) => {
    const key = `${fontSize}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = `${fontSize}px ${FONT_FAMILY}`;
      w = ctx.measureText(text).width;
      if (cache.size > 5000) cache.clear();
      cache.set(key, w);
    }
    return w;
  });
  return true;
}
