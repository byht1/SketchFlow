import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { hasPending, redo, undo } from '../../src/model';
import type { Diagram } from '../../src/model';
import { HeuristicRecognizer } from '../../src/recognition';
import {
  applyFormat,
  applyLayout,
  applyPendingStroke,
  createEditorState,
  travel,
} from '../../src/ui/editorState';
import {
  AUTOLAYOUT_DELAYS,
  DEFAULT_AUTOLAYOUT_DELAY,
  parseAutoLayoutDelay,
  parseMode,
  parseRecognizeDelay,
} from '../../src/ui/formatPreferences';
import { AUTO_LAYOUT_DELAY_MS } from '../../src/ui/layoutRun';
import {
  idleTimer,
  isDue,
  msUntilDue,
  pendingTimerReducer,
  strokeRoute,
} from '../../src/ui/pendingTimer';
import type { PendingTimer, PendingTimerEvent } from '../../src/ui/pendingTimer';
import { handStroke } from '../recognition/handStroke';

const recognizer = new HeuristicRecognizer();
const top = handStroke('top', [
  [100, 100],
  [300, 100],
  [300, 220],
]);
const bottom = handStroke('bottom', [
  [300, 220],
  [100, 220],
  [100, 100],
]);

const shift = (d: Diagram): Diagram => ({
  ...d,
  nodes: Object.fromEntries(
    Object.entries(d.nodes).map(([id, n]) => [id, { ...n, bounds: { ...n.bounds, x: 40 } }]),
  ),
});

describe('Sketch mode editor state', () => {
  const raw = [top, bottom].reduce(
    (s, st: Stroke) => applyPendingStroke(s, st),
    createEditorState(),
  );

  it('keeps each raw stroke pending as its own history entry', () => {
    expect(raw.history.past).toHaveLength(2);
    const strokes = Object.values(raw.history.present.freeStrokes);
    expect(strokes.map((s) => s.pending)).toEqual([true, true]);
    expect(strokes[0]!.points).toHaveLength(top.points.length);
    expect(Object.keys(raw.history.present.nodes)).toHaveLength(0);
    expect(raw.autoBase).toBeNull();
  });

  it('Format is one entry; undo restores the raw sketch exactly, redo the result', () => {
    const { state, units } = applyFormat(raw, recognizer);
    expect(units).toHaveLength(1);
    expect(hasPending(state.history.present)).toBe(false);
    expect(Object.values(state.history.present.nodes).map((n) => n.shape)).toEqual(['rectangle']);
    expect(state.history.past).toHaveLength(3);
    const back = travel(state, undo);
    expect(back.history.present).toBe(raw.history.present);
    expect(travel(back, redo).history.present).toBe(state.history.present);
    // A second undo removes the last raw stroke.
    expect(Object.keys(travel(back, undo).history.present.freeStrokes)).toHaveLength(1);
  });

  it('the layout after Format folds into the same entry', () => {
    const { state } = applyFormat(raw, recognizer);
    const laid = applyLayout(state, state.history.present, shift(state.history.present), true);
    expect(laid.history.past).toHaveLength(3);
    expect(travel(laid, undo).history.present).toBe(raw.history.present);
  });

  it('Format with nothing pending is a no-op', () => {
    const s = createEditorState();
    const r = applyFormat(s, recognizer);
    expect(r.state).toBe(s);
    expect(r.units).toEqual([]);
  });
});

describe('pending timer', () => {
  const run = (events: PendingTimerEvent[]): PendingTimer =>
    events.reduce(pendingTimerReducer, idleTimer);

  it('routes strokes by mode and delay (0 keeps the instant path)', () => {
    expect(strokeRoute('instant', 0)).toBe('recognize');
    expect(strokeRoute('instant', 500)).toBe('pending-timed');
    expect(strokeRoute('sketch', 0)).toBe('pending');
    expect(strokeRoute('sketch', 2000)).toBe('pending');
  });

  it('fires one delay after the last stroke ends', () => {
    const s = run([{ type: 'stroke-start' }, { type: 'stroke-end', now: 1000, delayMs: 1000 }]);
    expect(msUntilDue(s, 1200)).toBe(800);
    expect(isDue(s, 1999)).toBe(false);
    expect(isDue(s, 2000)).toBe(true);
    expect(isDue(s, 2500, true)).toBe(false);
  });

  it('a new stroke resets the timer', () => {
    const s = run([{ type: 'stroke-end', now: 1000, delayMs: 1000 }, { type: 'stroke-start' }]);
    expect(s.deadline).toBeNull();
    expect(isDue(s, 5000)).toBe(false);
    const s2 = pendingTimerReducer(s, { type: 'stroke-end', now: 1800, delayMs: 1000 });
    expect(isDue(s2, 2000)).toBe(false);
    expect(isDue(s2, 2800)).toBe(true);
  });

  it('fires once, and cancel forgets the pause', () => {
    const armed = run([{ type: 'stroke-end', now: 0, delayMs: 500 }]);
    const fired = pendingTimerReducer(armed, { type: 'fired' });
    expect(isDue(fired, 10_000)).toBe(false);
    expect(msUntilDue(fired, 0)).toBeNull();
    expect(pendingTimerReducer(armed, { type: 'cancel' })).toBe(idleTimer);
    expect(pendingTimerReducer(idleTimer, { type: 'cancel' })).toBe(idleTimer);
  });
});

describe('formatting preferences', () => {
  it('reads the mode; anything else is Instant', () => {
    expect(parseMode('sketch')).toBe('sketch');
    for (const v of ['instant', null, '', 'Sketch', '{}']) expect(parseMode(v)).toBe('instant');
  });

  it('reads delays from their choices; corrupted values give the defaults', () => {
    expect(parseRecognizeDelay('2000')).toBe(2000);
    expect(parseRecognizeDelay('500')).toBe(500);
    for (const v of [null, '', '-1', '1500', '1e3', '2000.0', 'abc', ' 500'])
      expect(parseRecognizeDelay(v)).toBe(0);
    expect(parseAutoLayoutDelay('5000')).toBe(5000);
    for (const v of [null, '0', '600ms', '99999999'])
      expect(parseAutoLayoutDelay(v)).toBe(DEFAULT_AUTOLAYOUT_DELAY);
  });

  it('keeps the original auto-align delay as the default', () => {
    expect(DEFAULT_AUTOLAYOUT_DELAY).toBe(AUTO_LAYOUT_DELAY_MS);
    expect(AUTOLAYOUT_DELAYS[0]).toBe(AUTO_LAYOUT_DELAY_MS);
  });
});
