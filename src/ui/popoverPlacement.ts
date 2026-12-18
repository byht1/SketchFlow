/**
 * Where a popover goes (pure). On a narrow screen it is a bottom sheet. Else it
 * sits beside the panel it belongs to (left, then right), level with its
 * trigger, or below/above the trigger when neither side fits; then it is
 * shifted to stay `margin` px inside the viewport.
 */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Placement = { mode: 'sheet' } | { mode: 'popover'; left: number; top: number };

/** At this viewport width and below the popover becomes a bottom sheet. */
export const SHEET_MAX_WIDTH = 600;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function placePopover(
  trigger: Box,
  panel: Box | null,
  size: Size,
  view: Size,
  gap = 8,
  margin = 8,
): Placement {
  if (view.width <= SHEET_MAX_WIDTH) return { mode: 'sheet' };
  const side = panel ?? trigger;
  let left: number;
  let top = trigger.y + trigger.height / 2 - 28;
  if (side.x - gap - size.width >= margin) left = side.x - gap - size.width;
  else if (side.x + side.width + gap + size.width <= view.width - margin)
    left = side.x + side.width + gap;
  else {
    left = trigger.x + trigger.width - size.width;
    const below = trigger.y + trigger.height + gap;
    top = below + size.height <= view.height - margin ? below : trigger.y - gap - size.height;
  }
  return {
    mode: 'popover',
    left: Math.round(clamp(left, margin, Math.max(margin, view.width - margin - size.width))),
    top: Math.round(clamp(top, margin, Math.max(margin, view.height - margin - size.height))),
  };
}

/**
 * A popover that drops down from a toolbar button: below the trigger, its right
 * edge level with the trigger's (or its left edge, when that fits better), and
 * above the trigger when there is no room below. A bottom sheet on a narrow screen.
 */
export function placeBelow(trigger: Box, size: Size, view: Size, gap = 8, margin = 8): Placement {
  if (view.width <= SHEET_MAX_WIDTH) return { mode: 'sheet' };
  const rightAligned = trigger.x + trigger.width - size.width;
  const left = rightAligned >= margin ? rightAligned : trigger.x;
  const below = trigger.y + trigger.height + gap;
  const top = below + size.height <= view.height - margin ? below : trigger.y - gap - size.height;
  return {
    mode: 'popover',
    left: Math.round(clamp(left, margin, Math.max(margin, view.width - margin - size.width))),
    top: Math.round(clamp(top, margin, Math.max(margin, view.height - margin - size.height))),
  };
}
