// @vitest-environment jsdom
/**
 * Smoke tests of the tool panel in jsdom: tools by key and by button, the shape
 * library, colours, eraser, arrow tool, marquee and free text. No ELK here.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/ui/App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(createElement(App)));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const svg = () => container.querySelector('svg.sf-canvas') as SVGSVGElement;
const button = (label: string) =>
  container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
const pressed = (label: string) => button(label).getAttribute('aria-pressed');

let clock = 1000;
function pointer(type: string, x: number, y: number, target: Element = svg()) {
  const Ctor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent;
  const e = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
  });
  Object.defineProperties(e, {
    pointerId: { value: 1 },
    pointerType: { value: 'mouse' },
    isPrimary: { value: true },
    timeStamp: { value: (clock += 10) },
  });
  target.dispatchEvent(e);
}

const click = (x: number, y: number) =>
  act(() => {
    pointer('pointerdown', x, y);
    pointer('pointerup', x, y);
  });

function drag(from: [number, number], to: [number, number]) {
  act(() => {
    pointer('pointerdown', ...from);
    for (let i = 1; i <= 5; i++)
      pointer(
        'pointermove',
        from[0] + ((to[0] - from[0]) * i) / 5,
        from[1] + ((to[1] - from[1]) * i) / 5,
      );
    pointer('pointerup', ...to);
  });
}

const key = (code: string, extra: KeyboardEventInit = {}) =>
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: code.slice(3).toLowerCase(), code, ...extra }),
    );
  });

const undoKey = () => key('KeyZ', { ctrlKey: true });

/** Open the library and place `shape` with a click at (x, y). */
function place(shape: string, x: number, y: number) {
  if (!container.querySelector('.sf-library')) act(() => button('Shapes').click());
  act(() => button(shape).click());
  click(x, y);
}

const nodes = () => container.querySelectorAll('.sf-node');

describe('tool panel (jsdom smoke)', () => {
  it('starts with the pencil and switches tools by key (physical code) and button', () => {
    expect(pressed('Pencil')).toBe('true');
    key('KeyV');
    expect(pressed('Select')).toBe('true');
    expect(pressed('Pencil')).toBe('false');
    // Ukrainian layout: the key is "м", the code is still KeyV → no change; KeyE → eraser.
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'у', code: 'KeyE' }));
    });
    expect(pressed('Eraser')).toBe('true');
    act(() => button('Text').click());
    expect(pressed('Text')).toBe('true');
    // Shift+A is still Align, not the arrow tool.
    key('KeyA', { shiftKey: true });
    expect(pressed('Arrow')).toBe('false');
    key('KeyA');
    expect(pressed('Arrow')).toBe('true');
  });

  it('places a library shape by click, then hands over to Select; Shift keeps the tool', () => {
    place('Cylinder (database)', 300, 300);
    expect(nodes()).toHaveLength(1);
    expect(container.querySelectorAll('.sf-node-detail')).toHaveLength(1);
    expect(pressed('Select')).toBe('true');

    act(() => button('Diamond (decision)').click());
    expect(pressed('Diamond (decision)')).toBe('true');
    act(() => {
      pointer('pointerdown', 600, 300);
      pointer('pointerup', 600, 300);
    });
    expect(pressed('Select')).toBe('true');
    act(() => button('Diamond (decision)').click());
    act(() => {
      const down = new (globalThis.PointerEvent ?? MouseEvent)('pointerdown', {
        bubbles: true,
        clientX: 600,
        clientY: 500,
        button: 0,
        buttons: 1,
        shiftKey: true,
      });
      Object.defineProperties(down, {
        pointerId: { value: 1 },
        pointerType: { value: 'mouse' },
        isPrimary: { value: true },
      });
      svg().dispatchEvent(down);
      pointer('pointerup', 600, 500);
    });
    expect(nodes()).toHaveLength(3);
    expect(pressed('Diamond (decision)')).toBe('true');
    // Escape leaves the shape tool for the tool before it.
    key('Escape', { key: 'Escape' });
    expect(pressed('Select')).toBe('true');
    // One undo per placement.
    undoKey();
    expect(nodes()).toHaveLength(2);
  });

  it('colours the selection; one undo reverts one colour change', () => {
    place('Rectangle', 300, 300);
    const panel = container.querySelector('.sf-style-panel')!;
    expect(panel).not.toBeNull();
    expect([...panel.querySelectorAll('.sf-style-name')].map((n) => n.textContent)).toEqual([
      'Line',
      'Fill',
      'Text',
    ]);
    act(() => button('Fill: Blue').click());
    expect((nodes()[0] as SVGElement).style.fill).toBe('rgb(208, 235, 255)');
    expect(pressed('Fill: Blue')).toBe('true');
    act(() => button('Line: Red').click());
    expect((nodes()[0] as SVGElement).style.stroke).toBe('rgb(224, 49, 49)');
    undoKey();
    expect((nodes()[0] as SVGElement).style.stroke).toBe('');
    expect((nodes()[0] as SVGElement).style.fill).toBe('rgb(208, 235, 255)');
    act(() => button('Fill: automatic, follows the light or dark theme').click());
    expect((nodes()[0] as SVGElement).style.fill).toBe('');
    // Escape clears the selection and hides the panel.
    key('Escape', { key: 'Escape' });
    expect(container.querySelector('.sf-style-panel')).toBeNull();
  });

  it('draws an arrow between two shapes with the Arrow tool; Shift draws a line', () => {
    place('Rectangle', 200, 200);
    place('Rectangle', 600, 200);
    key('KeyA');
    drag([200, 200], [600, 200]);
    const edges = container.querySelectorAll('path.sf-edge');
    expect(edges).toHaveLength(1);
    expect(edges[0]!.getAttribute('marker-end')).toBe('url(#sf-arrowhead)');
    // The arrow is selected: colour it and it gets its own arrowhead marker.
    act(() => button('Line: Green').click());
    expect(container.querySelector('marker#sf-arrowhead-2f9e44')).not.toBeNull();
    expect(container.querySelector('path.sf-edge')!.getAttribute('marker-end')).toBe(
      'url(#sf-arrowhead-2f9e44)',
    );
  });

  it('erases every element the eraser path touches, as one undo step', () => {
    place('Rectangle', 200, 200);
    place('Ellipse', 500, 200);
    key('KeyE');
    drag([100, 200], [600, 200]);
    expect(nodes()).toHaveLength(0);
    undoKey();
    expect(nodes()).toHaveLength(2);
  });

  it('selects with a marquee and moves the selection with the Select tool', () => {
    place('Rectangle', 200, 200);
    place('Rectangle', 500, 200);
    key('Escape', { key: 'Escape' });
    key('KeyV');
    drag([50, 50], [700, 400]);
    expect(container.querySelectorAll('.sf-selected-frame')).toHaveLength(2);
    const before = nodes()[0]!.getAttribute('x');
    drag([200, 200], [250, 220]);
    expect(Number(nodes()[0]!.getAttribute('x'))).toBe(Number(before) + 50);
    expect(container.querySelectorAll('.sf-selected-frame')).toHaveLength(2);
  });

  it('resizes the single selected node with a handle', () => {
    place('Rectangle', 200, 200); // 160 × 64 at (120, 168)
    expect(container.querySelectorAll('.sf-handle')).toHaveLength(8);
    // The "se" handle sits on the frame corner (6 px outside the node).
    drag([286, 238], [326, 278]);
    expect(nodes()[0]!.getAttribute('width')).toBe('200');
    expect(nodes()[0]!.getAttribute('height')).toBe('104');
  });

  it('drags a library shape onto the canvas with pointer events (ghost, then drop)', () => {
    if (!container.querySelector('.sf-library')) act(() => button('Shapes').click());
    const item = button('Parallelogram (input/output)');
    const over = vi.fn<(x: number, y: number) => Element | null>(() => svg());
    const original = document.elementFromPoint;
    document.elementFromPoint = over;
    try {
      act(() => {
        pointer('pointerdown', 20, 100, item);
        pointer('pointermove', 200, 300, item);
        pointer('pointermove', 400, 300, item);
      });
      expect(container.querySelector('.sf-ghost-shape polygon')).not.toBeNull();
      expect(nodes()).toHaveLength(0);
      act(() => pointer('pointerup', 400, 300, item));
      expect(nodes()).toHaveLength(1);
      expect(container.querySelector('.sf-ghost-shape')).toBeNull();
      // The click that follows the drag does not pick the shape as a tool.
      act(() => item.click());
      expect(pressed('Parallelogram (input/output)')).toBe('false');

      // Escape cancels a drag; releasing over a panel (not the canvas) drops nothing.
      act(() => {
        pointer('pointerdown', 20, 100, item);
        pointer('pointermove', 400, 400, item);
      });
      key('Escape', { key: 'Escape' });
      expect(container.querySelector('.sf-ghost-shape')).toBeNull();
      act(() => pointer('pointerup', 400, 400, item));
      expect(nodes()).toHaveLength(1);
      over.mockImplementation(() => item);
      act(() => {
        pointer('pointerdown', 20, 100, item);
        pointer('pointermove', 30, 120, item);
        pointer('pointerup', 30, 120, item);
      });
      expect(nodes()).toHaveLength(1);
    } finally {
      document.elementFromPoint = original;
    }
  });

  it('adds free text with the Text tool; an empty text adds nothing', () => {
    key('KeyT');
    click(400, 400);
    let field = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(field.placeholder).toBe('Type text…');
    act(() => {
      field.value = 'Hello';
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelector('text.sf-free-text')!.textContent).toBe('Hello');
    expect(container.querySelector('.sf-style-name')!.textContent).toBe('Text');

    click(100, 100);
    field = container.querySelector('textarea') as HTMLTextAreaElement;
    act(() => {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelectorAll('text.sf-free-text')).toHaveLength(1);
    undoKey();
    expect(container.querySelectorAll('text.sf-free-text')).toHaveLength(0);
  });
});
