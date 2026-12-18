/**
 * Free text: a text label on the canvas that belongs to no node or edge. Pure.
 * Its box is measured with the shared text metrics (see shared/text.ts), so the
 * canvas, hit tests and exports agree.
 */
import type { Rect, Vec } from '../geometry/types.ts';
import { createId } from '../shared/id.ts';
import { CHAR_WIDTH, FONT_SIZE, LINE_HEIGHT, textWidth } from '../shared/text.ts';
import type { Diagram, FreeText } from './types.ts';

export const FREE_TEXT_FONT_SIZE = FONT_SIZE;

export function createFreeText(position: Vec, text: string): FreeText {
  return { id: createId('t'), position: { x: position.x, y: position.y }, text };
}

export function addFreeText(d: Diagram, t: FreeText): Diagram {
  return { ...d, texts: { ...d.texts, [t.id]: t } };
}

export const freeTextLines = (t: Pick<FreeText, 'text'>): string[] => t.text.split('\n');

/** Box of the text block, centered on `position`. */
export function freeTextBox(t: Pick<FreeText, 'text' | 'position'>): Rect {
  const lines = freeTextLines(t);
  const width = Math.max(CHAR_WIDTH, ...lines.map((l) => textWidth(l, FREE_TEXT_FONT_SIZE)));
  const height = lines.length * LINE_HEIGHT;
  return { x: t.position.x - width / 2, y: t.position.y - height / 2, width, height };
}
