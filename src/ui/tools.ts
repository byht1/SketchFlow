/**
 * The tool panel's state machine. Pure.
 *
 * - One tool is active. The shape-library item becomes a "place shape" tool.
 * - After a shape is placed the Select tool takes over (like draw.io); Shift
 *   while placing keeps the shape tool.
 * - Escape, step by step: cancel the gesture in progress; else leave a shape
 *   tool for the tool that was active before it; else clear the selection.
 * - Tool keys use the physical key (`code`), so they work on any layout, and
 *   need no modifier: P, V, E, A, T. Shift+A stays Align.
 */
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { KeyLike } from './shortcuts.ts';

export type BasicTool = 'pencil' | 'select' | 'eraser' | 'arrow' | 'text';

export type Tool = { kind: BasicTool } | { kind: 'shape'; shape: ShapeKind };

export interface ToolState {
  tool: Tool;
  /** The basic tool to go back to when a shape tool is left. */
  previous: BasicTool;
}

export const BASIC_TOOLS: readonly BasicTool[] = ['pencil', 'select', 'eraser', 'arrow', 'text'];

export const initialToolState: ToolState = { tool: { kind: 'pencil' }, previous: 'pencil' };

/** Physical key of each tool. */
export const TOOL_KEYS: Record<BasicTool, string> = {
  pencil: 'KeyP',
  select: 'KeyV',
  eraser: 'KeyE',
  arrow: 'KeyA',
  text: 'KeyT',
};

/** The letter shown in tooltips. */
export const toolKeyLabel = (tool: BasicTool): string => TOOL_KEYS[tool].slice(3);

/** The tool a plain key press selects, or null (any modifier or Shift → null). */
export function toolForKey(e: KeyLike): BasicTool | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null;
  const code = e.code ?? '';
  return BASIC_TOOLS.find((t) => TOOL_KEYS[t] === code) ?? null;
}

export const isShapeTool = (t: Tool): t is { kind: 'shape'; shape: ShapeKind } =>
  t.kind === 'shape';

export const sameTool = (a: Tool, b: Tool): boolean =>
  a.kind === b.kind && (!isShapeTool(a) || (isShapeTool(b) && a.shape === b.shape));

/** Make `tool` active. Choosing a shape remembers the basic tool to return to. */
export function chooseTool(s: ToolState, tool: Tool): ToolState {
  if (sameTool(s.tool, tool)) return s;
  const previous = isShapeTool(s.tool) ? s.previous : s.tool.kind;
  return { tool, previous: isShapeTool(tool) ? previous : tool.kind };
}

/** After a shape was placed: Select, unless `keep` (Shift) keeps the shape tool. */
export function afterPlace(s: ToolState, keep: boolean): ToolState {
  if (keep || !isShapeTool(s.tool)) return s;
  return { tool: { kind: 'select' }, previous: 'select' };
}

export type EscapeStep = 'cancel-gesture' | 'leave-shape-tool' | 'clear-selection' | 'none';

/** What one Escape press does now (see the module comment). */
export function escapeStep(
  s: ToolState,
  ctx: { gestureActive: boolean; selectionEmpty: boolean },
): EscapeStep {
  if (ctx.gestureActive) return 'cancel-gesture';
  if (isShapeTool(s.tool)) return 'leave-shape-tool';
  if (!ctx.selectionEmpty) return 'clear-selection';
  return 'none';
}

/** The tool state after an Escape step. */
export function applyEscape(s: ToolState, step: EscapeStep): ToolState {
  return step === 'leave-shape-tool' ? { tool: { kind: s.previous }, previous: s.previous } : s;
}
