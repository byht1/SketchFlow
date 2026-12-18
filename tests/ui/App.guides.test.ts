// @vitest-environment jsdom
/**
 * Smart alignment guides in the app (jsdom): snapping while moving and placing,
 * Alt and the preference turn it off, one history entry per drag, Escape cancels.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/ui/App';
import { SNAP_KEY } from '../../src/ui/snapPreference';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(createElement(App)));
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  mount();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const svg = () => container.querySelector('svg.sf-canvas') as SVGSVGElement;
const button = (label: string) =>
  container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

let clock = 1000;
function pointer(type: string, x: number, y: number, altKey = false) {
  const Ctor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent;
  const e = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    altKey,
  });
  Object.defineProperties(e, {
    pointerId: { value: 1 },
    pointerType: { value: 'mouse' },
    isPrimary: { value: true },
    timeStamp: { value: (clock += 10) },
  });
  svg().dispatchEvent(e);
}

const key = (k: string, type = 'keydown', extra: KeyboardEventInit = {}) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent(type, { key: k, ...extra }));
  });

/** Open the library and place a rectangle (160 × 64) centered at (x, y) with a click. */
function place(x: number, y: number) {
  if (!container.querySelector('.sf-library')) act(() => button('Shapes').click());
  act(() => button('Rectangle').click());
  act(() => {
    pointer('pointerdown', x, y);
    pointer('pointerup', x, y);
  });
}

const nodeX = (i: number) => Number(container.querySelectorAll('.sf-node')[i]!.getAttribute('x'));
const guideLines = () => container.querySelectorAll('.sf-guides .sf-guide-line');

/** Press at `from` and move to `to` in steps, without releasing. */
function press(from: [number, number], to: [number, number], altKey = false) {
  act(() => {
    pointer('pointerdown', ...from, altKey);
    for (let i = 1; i <= 4; i++)
      pointer(
        'pointermove',
        from[0] + ((to[0] - from[0]) * i) / 4,
        from[1] + ((to[1] - from[1]) * i) / 4,
        altKey,
      );
  });
}

describe('smart alignment guides (jsdom)', () => {
  it('a placed shape snaps to the center line of another one', () => {
    place(200, 200); // x 120
    place(204, 400);
    expect(nodeX(1)).toBe(120);
  });

  it('moving snaps and shows guides; release commits one history entry', () => {
    place(200, 200); // x 120
    place(500, 400); // x 420, selected, Select tool active
    press([500, 400], [205, 400]);
    // Pointer offset −295 → x 125; center 205 snaps to 200.
    expect(nodeX(1)).toBe(120);
    expect(guideLines().length).toBeGreaterThan(0);
    act(() => pointer('pointerup', 205, 400));
    expect(nodeX(1)).toBe(120);
    expect(container.querySelector('.sf-guides')).toBeNull();
    key('z', 'keydown', { ctrlKey: true, code: 'KeyZ' } as KeyboardEventInit);
    expect(nodeX(1)).toBe(420);
  });

  it('Alt held moves freely; pressing Alt mid-drag re-snaps at once', () => {
    place(200, 200);
    place(500, 400);
    press([500, 400], [205, 400], true);
    expect(nodeX(1)).toBe(125);
    expect(container.querySelector('.sf-guides')).toBeNull();
    key('Alt', 'keyup', { altKey: false });
    expect(nodeX(1)).toBe(120);
    key('Alt', 'keydown', { altKey: true });
    expect(nodeX(1)).toBe(125);
    act(() => pointer('pointerup', 205, 400, true));
    expect(nodeX(1)).toBe(125);
  });

  it('Escape cancels the drag and its guides', () => {
    place(200, 200);
    place(500, 400);
    press([500, 400], [205, 400]);
    expect(guideLines().length).toBeGreaterThan(0);
    key('Escape');
    expect(nodeX(1)).toBe(420);
    expect(container.querySelector('.sf-guides')).toBeNull();
    act(() => pointer('pointerup', 205, 400));
    expect(nodeX(1)).toBe(420);
  });

  it('the settings switch turns snapping off and is remembered', () => {
    const toggle = () => button('Snap to alignment guides');
    // The switch lives in the settings popover.
    expect(toggle()).toBeNull();
    act(() => button('Settings').click());
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    act(() => toggle().click());
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem(SNAP_KEY)).toBe('off');
    place(200, 200);
    place(204, 400);
    expect(nodeX(1)).toBe(124);

    act(() => root.unmount());
    container.remove();
    mount();
    act(() => button('Settings').click());
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });
});
