/**
 * Pure editor state transitions used by App: history entries for edits, strokes,
 * layouts and file loads. Kept out of React so the history rules are unit-tested.
 */
import type { Stroke } from '../input/types.ts';
import { addFreeStroke, createPendingStroke, emptyDiagram } from '../model/diagram.ts';
import { amend, createHistory, push, setSettings } from '../model/history.ts';
import type { History } from '../model/history.ts';
import { setLabel } from '../model/label.ts';
import { emptySelection, pruneSelection } from '../model/selection.ts';
import type { ElementIds, ElementRef } from '../model/selection.ts';
import type { Diagram } from '../model/types.ts';
import type { Recognition, Recognizer } from '../recognition/types.ts';
import { commitStroke, initialCommitState } from './commitStroke.ts';
import type { CommitState } from './commitStroke.ts';
import { formatPending } from './formatPending.ts';
import type { FormatUnit } from './formatPending.ts';

export interface EditorState {
  history: History;
  /** Two-stroke-arrow state; reset by every change that is not a recognized stroke. */
  commit: CommitState;
  selection: ElementIds;
  /**
   * The present pushed by the last edit that triggers an automatic layout (a
   * stroke or a label edit). An auto layout of exactly this diagram is folded
   * into that edit's history entry, so one undo reverts both.
   */
  autoBase: Diagram | null;
}

export function createEditorState(d: Diagram = emptyDiagram()): EditorState {
  return {
    history: createHistory(d),
    commit: initialCommitState,
    selection: emptySelection,
    autoBase: null,
  };
}

/** Apply a non-stroke edit as one history entry (no entry if `next` is unchanged). */
export function applyEdit(s: EditorState, next: Diagram): EditorState {
  const history = push(s.history, next);
  if (history === s.history) return s;
  return {
    history,
    commit: initialCommitState,
    selection: pruneSelection(next, s.selection),
    autoBase: null,
  };
}

/** Undo/redo: move through history, drop the pending arrow line, prune the selection. */
export function travel(s: EditorState, step: (h: History) => History): EditorState {
  const history = step(s.history);
  if (history === s.history) return s;
  return {
    history,
    commit: initialCommitState,
    selection: pruneSelection(history.present, s.selection),
    autoBase: null,
  };
}

/** One recognized stroke (incl. a two-stroke arrow conversion) = one history entry. */
export function applyStroke(s: EditorState, stroke: Stroke, recognition: Recognition): EditorState {
  const r = commitStroke(s.history.present, s.commit, stroke, recognition);
  const history = push(s.history, r.diagram);
  return { ...s, history, commit: r.state, autoBase: history.present };
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * A raw stroke kept for later formatting (Sketch mode, or a recognition delay):
 * one history entry, no automatic layout.
 */
export function applyPendingStroke(s: EditorState, stroke: Stroke): EditorState {
  const points = stroke.points.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
  return applyEdit(s, addFreeStroke(s.history.present, createPendingStroke(points)));
}

/**
 * Format all pending strokes (see formatPending) as one history entry: undo
 * brings the raw sketch back exactly. A layout of the result started with
 * `auto` folds into the same entry. Nothing pending: `s` unchanged.
 */
export function applyFormat(
  s: EditorState,
  recognizer: Recognizer,
): { state: EditorState; units: FormatUnit[] } {
  const r = formatPending(s.history.present, recognizer);
  const out = applyEdit(s, r.diagram);
  if (out === s) return { state: s, units: [] };
  return { state: { ...out, autoBase: out.history.present }, units: r.units };
}

/**
 * An edit that triggers an automatic layout in Auto mode (a placed shape, an
 * arrow drawn with the Arrow tool): one history entry, and an auto layout of
 * the result folds into it.
 */
export function applyAutoEdit(s: EditorState, next: Diagram): EditorState {
  const out = applyEdit(s, next);
  return out === s ? s : { ...out, autoBase: out.history.present };
}

/** Set a node or edge label as one history entry; a no-op adds nothing. */
export function applyLabel(s: EditorState, ref: ElementRef, text: string): EditorState {
  const next = applyEdit(s, setLabel(s.history.present, ref, text));
  return next === s ? s : { ...next, autoBase: next.history.present };
}

/**
 * Apply a layout `result` computed from `started`. Dropped if the diagram changed
 * meanwhile. An automatic layout of the diagram an edit just produced amends that
 * edit's entry; any other layout (Align, direction change) is its own entry.
 */
export function applyLayout(
  s: EditorState,
  started: Diagram,
  result: Diagram,
  auto: boolean,
): EditorState {
  if (s.history.present !== started || result === started) return s;
  if (!auto || s.autoBase !== started) return applyEdit(s, result);
  return {
    history: amend(s.history, result),
    commit: initialCommitState,
    selection: pruneSelection(result, s.selection),
    autoBase: null,
  };
}

/**
 * Replace the whole diagram (Open file) as one undoable entry. The file's
 * settings apply to every snapshot, as settings are not part of undo.
 */
export function replaceDiagram(s: EditorState, loaded: Diagram): EditorState {
  const pushed = push(s.history, { ...loaded, settings: s.history.present.settings });
  return {
    history: setSettings(pushed, loaded.settings),
    commit: initialCommitState,
    selection: emptySelection,
    autoBase: null,
  };
}
