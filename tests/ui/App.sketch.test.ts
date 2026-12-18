// @vitest-environment jsdom
/**
 * Sketch mode, the recognition delay and the settings popover in the app
 * (jsdom). ELK is replaced by a fake layout that moves every node by 8 px.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Diagram } from '../../src/model';
import { App } from '../../src/ui/App';
import {
  AUTOLAYOUT_DELAY_KEY,
  MODE_KEY,
  RECOGNIZE_DELAY_KEY,
} from '../../src/ui/formatPreferences';
import { LANGUAGE_KEY } from '../../src/ui/i18n';

const layout = vi.hoisted(() => ({
  calls: 0,
  fake: (d: Diagram): Diagram => ({
    ...d,
    nodes: Object.fromEntries(
      Object.entries(d.nodes).map(([id, n]) => [
        id,
        { ...n, bounds: { ...n.bounds, x: n.bounds.x + 8 } },
      ]),
    ),
  }),
}));
vi.mock('../../src/layout/index.ts', () => ({
  layoutDiagram: (d: Diagram) => {
    layout.calls += 1;
    return Promise.resolve(layout.fake(d));
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let clock = 1000;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  layout.calls = 0;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const mount = () => act(() => root.render(createElement(App)));
const svg = () => container.querySelector('svg.sf-canvas') as SVGSVGElement;
const button = (label: string) =>
  [...container.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === label || b.textContent?.startsWith(label),
  ) as HTMLButtonElement | undefined;
const pending = () => container.querySelectorAll('path.sf-pending').length;
const nodes = () => [...container.querySelectorAll('rect.sf-node')];

function pointer(type: string, x: number, y: number) {
  const Ctor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent;
  const e = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
  });
  clock += 8;
  Object.defineProperties(e, {
    pointerId: { value: 1 },
    pointerType: { value: 'mouse' },
    isPrimary: { value: true },
    timeStamp: { value: clock },
  });
  svg().dispatchEvent(e);
}

/** One stroke through `pts`, densified to ~12 px steps. */
function draw(pts: [number, number][]) {
  const dense: [number, number][] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k]!;
    const [bx, by] = pts[k + 1]!;
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 12));
    for (let i = 0; i < n; i++) dense.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]);
  }
  dense.push(pts[pts.length - 1]!);
  act(() => {
    dense.forEach(([x, y], i) => pointer(i === 0 ? 'pointerdown' : 'pointermove', x, y));
    const [lx, ly] = dense[dense.length - 1]!;
    pointer('pointerup', lx, ly);
  });
}

const L1: [number, number][] = [
  [100, 100],
  [300, 100],
  [300, 220],
];
const L2: [number, number][] = [
  [300, 220],
  [100, 220],
  [100, 102],
];
const BOX: [number, number][] = [
  [400, 100],
  [560, 100],
  [560, 180],
  [400, 180],
  [400, 102],
];

const key = (init: KeyboardEventInit) =>
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init })));
const undoKey = () => key({ key: 'z', code: 'KeyZ', ctrlKey: true });
const flush = () => act(async () => {});

describe('Sketch mode (jsdom)', () => {
  it('keeps strokes raw, formats and aligns them in one step, undo restores the sketch', async () => {
    mount();
    expect(button('Format')).toBeUndefined();
    act(() => button('Sketch')!.click());
    expect(localStorage.getItem(MODE_KEY)).toBe('sketch');
    expect(button('Format')!.disabled).toBe(true);

    draw(L1);
    draw(L2);
    expect(pending()).toBe(2);
    expect(nodes()).toHaveLength(0);
    expect(button('Format')!.textContent).toContain('2');
    act(() => vi.advanceTimersByTime(5000));
    expect(pending()).toBe(2);

    act(() => button('Format')!.click());
    expect(pending()).toBe(0);
    expect(nodes()).toHaveLength(1);
    expect(layout.calls).toBe(1);
    await flush();
    act(() => vi.advanceTimersByTime(1000));
    const x = Number(nodes()[0]!.getAttribute('x'));

    undoKey();
    expect(nodes()).toHaveLength(0);
    expect(pending()).toBe(2);
    undoKey();
    expect(pending()).toBe(1);
    key({ key: 'y', code: 'KeyY', ctrlKey: true });
    key({ key: 'y', code: 'KeyY', ctrlKey: true });
    expect(Number(nodes()[0]!.getAttribute('x'))).toBe(x);
  });

  it('Shift+F formats; the button stays while strokes wait after switching to Instant', () => {
    localStorage.setItem(MODE_KEY, 'sketch');
    mount();
    draw(BOX);
    act(() => button('Instant')!.click());
    expect(button('Format')).toBeDefined();
    expect(pending()).toBe(1);
    key({ key: 'F', code: 'KeyF', shiftKey: true });
    expect(pending()).toBe(0);
    expect(nodes()).toHaveLength(1);
    expect(button('Format')).toBeUndefined();
  });
});

describe('recognition delay (jsdom)', () => {
  it('formats strokes together after the pause; a new stroke restarts it', () => {
    localStorage.setItem(RECOGNIZE_DELAY_KEY, '1000');
    mount();
    draw(L1);
    expect(pending()).toBe(1);
    expect(svg().classList).toContain('sf-waiting');
    act(() => vi.advanceTimersByTime(900));
    draw(L2);
    act(() => vi.advanceTimersByTime(900));
    expect(pending()).toBe(2);
    act(() => vi.advanceTimersByTime(200));
    expect(pending()).toBe(0);
    expect(nodes()).toHaveLength(1);
    expect(svg().classList).not.toContain('sf-waiting');
    expect(layout.calls).toBe(0);

    // Undo: the raw strokes come back and stay (no new pause), then one goes.
    undoKey();
    expect(pending()).toBe(2);
    act(() => vi.advanceTimersByTime(5000));
    expect(pending()).toBe(2);
    undoKey();
    expect(pending()).toBe(1);
  });

  it('delay 0 keeps the instant path', () => {
    localStorage.setItem(RECOGNIZE_DELAY_KEY, 'corrupted');
    mount();
    draw(BOX);
    expect(pending()).toBe(0);
    expect(nodes()).toHaveLength(1);
  });
});

describe('auto-align delay (jsdom)', () => {
  it('waits for the stored pause', () => {
    localStorage.setItem(AUTOLAYOUT_DELAY_KEY, '2000');
    mount();
    act(() => button('Auto')!.click());
    draw(BOX);
    act(() => vi.advanceTimersByTime(1990));
    expect(layout.calls).toBe(0);
    act(() => vi.advanceTimersByTime(20));
    expect(layout.calls).toBe(1);
  });
});

describe('settings popover (jsdom)', () => {
  it('shows the delays in the UI language and stores a choice', () => {
    localStorage.setItem(LANGUAGE_KEY, 'uk');
    mount();
    act(() => button('Налаштування')!.click());
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Розпізнавати після паузи');
    expect(dialog.textContent).toContain('0,5 с');
    const radios = [...dialog.querySelectorAll('[role="radio"]')] as HTMLButtonElement[];
    expect(radios.map((r) => r.textContent)).toEqual([
      'Одразу',
      '0,5 с',
      '1 с',
      '2 с',
      '3 с',
      '0,6 с',
      '1 с',
      '2 с',
      '3 с',
      '5 с',
    ]);
    act(() => radios[3]!.click());
    expect(localStorage.getItem(RECOGNIZE_DELAY_KEY)).toBe('2000');
    expect(radios[3]!.getAttribute('aria-checked')).toBe('true');
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
