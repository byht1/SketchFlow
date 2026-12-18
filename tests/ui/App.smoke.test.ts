// @vitest-environment jsdom
/**
 * Smoke test of the whole App in jsdom: draw a box with synthetic pointer events,
 * label it by double-click, undo, and check the autosave. No layout (ELK) here.
 */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTOSAVE_KEY } from '../../src/storage';
import { App } from '../../src/ui/App';
import { LANGUAGE_KEY } from '../../src/ui/i18n';
import { THEME_KEY } from '../../src/ui/theme';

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
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const svg = () => container.querySelector('svg.sf-canvas') as SVGSVGElement;

function pointer(type: string, x: number, y: number, t: number) {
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
    timeStamp: { value: t },
  });
  svg().dispatchEvent(e);
}

/** A hand-like rectangle stroke, corner (x, y), size w × h. */
function drawRect(x: number, y: number, w: number, h: number, t0: number) {
  const pts: [number, number][] = [];
  const side = (ax: number, ay: number, bx: number, by: number) => {
    for (let i = 0; i < 12; i++) pts.push([ax + ((bx - ax) * i) / 12, ay + ((by - ay) * i) / 12]);
  };
  side(x, y, x + w, y);
  side(x + w, y, x + w, y + h);
  side(x + w, y + h, x, y + h);
  side(x, y + h, x, y + 2);
  pts.push([x + 2, y]);
  act(() => {
    pts.forEach(([px, py], i) =>
      pointer(i === 0 ? 'pointerdown' : 'pointermove', px, py, t0 + i * 8),
    );
    const [lx, ly] = pts[pts.length - 1]!;
    pointer('pointerup', lx, ly, t0 + pts.length * 8);
  });
}

describe('App (jsdom smoke)', () => {
  it('draws, labels, undoes and autosaves', () => {
    act(() => root.render(createElement(App)));
    expect(container.querySelector('.sf-empty-hint')!.className).not.toContain('sf-hidden');
    const exportBtn = [...container.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-haspopup') === 'menu',
    )!;
    expect(exportBtn.disabled).toBe(true);

    drawRect(100, 100, 160, 80, 1000);
    expect(container.querySelectorAll('rect.sf-node')).toHaveLength(1);
    expect(container.querySelector('.sf-empty-hint')!.className).toContain('sf-hidden');
    expect(exportBtn.disabled).toBe(false);

    // Double-click the box: an inline field opens; Enter commits the label.
    act(() => {
      svg().dispatchEvent(
        new MouseEvent('dblclick', { bubbles: true, clientX: 180, clientY: 140 }),
      );
    });
    const field = container.querySelector('textarea.sf-label-editor') as HTMLTextAreaElement;
    expect(field).not.toBeNull();
    act(() => {
      field.value = 'Start';
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('.sf-node-label')!.textContent).toBe('Start');

    // Autosave after the debounce.
    act(() => vi.advanceTimersByTime(600));
    const saved = JSON.parse(localStorage.getItem(AUTOSAVE_KEY)!);
    expect(Object.values(saved.diagram.nodes).map((n) => (n as { label: string }).label)).toEqual([
      'Start',
    ]);

    // Undo removes the label, then the box.
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true }));
    });
    expect(container.querySelector('.sf-node-label')).toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true }));
    });
    expect(container.querySelectorAll('rect.sf-node')).toHaveLength(0);
  });

  it('double-click on empty canvas opens nothing and adds nothing', () => {
    act(() => root.render(createElement(App)));
    act(() => {
      pointer('pointerdown', 400, 400, 10);
      pointer('pointerup', 400, 400, 20);
      pointer('pointerdown', 400, 400, 30);
      pointer('pointerup', 400, 400, 40);
      svg().dispatchEvent(
        new MouseEvent('dblclick', { bubbles: true, clientX: 400, clientY: 400 }),
      );
    });
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelectorAll('path.sf-free, rect.sf-node')).toHaveLength(0);
  });

  it('restores the autosaved diagram and ignores a corrupted one', () => {
    localStorage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({
        format: 'sketchflow',
        version: 1,
        diagram: {
          nodes: {
            a: {
              id: 'a',
              shape: 'diamond',
              bounds: { x: 10, y: 10, width: 128, height: 96 },
              label: 'ok?',
            },
          },
        },
      }),
    );
    act(() => root.render(createElement(App)));
    expect(container.querySelectorAll('polygon.sf-node')).toHaveLength(1);
    act(() => root.unmount());

    localStorage.setItem(AUTOSAVE_KEY, '{broken');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    root = createRoot(container);
    act(() => root.render(createElement(App)));
    expect(container.querySelectorAll('.sf-node')).toHaveLength(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('switches the language at once, stores it and sets <html lang>', () => {
    act(() => root.render(createElement(App)));
    const buttonTexts = () => [...container.querySelectorAll('button')].map((b) => b.textContent);
    expect(buttonTexts()).toContain('Undo');
    expect(document.documentElement.lang).toBe('en');

    const select = container.querySelector('select.sf-language') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'English',
      'Deutsch',
      'Українська',
    ]);
    act(() => {
      select.value = 'de';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(buttonTexts()).toContain('Rückgängig');
    expect(buttonTexts()).not.toContain('Undo');
    expect(container.querySelector('svg.sf-canvas')!.getAttribute('aria-label')).toBe(
      'Zeichenfläche',
    );
    expect(document.documentElement.lang).toBe('de');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('de');
  });

  it('starts in the stored language and ignores a corrupted one', () => {
    localStorage.setItem(LANGUAGE_KEY, 'uk');
    act(() => root.render(createElement(App)));
    expect(container.querySelector('.sf-empty-hint p')!.textContent).toBe(
      'Малюйте тут прямокутники і стрілки…',
    );
    act(() => root.unmount());

    localStorage.setItem(LANGUAGE_KEY, 'klingon');
    root = createRoot(container);
    act(() => root.render(createElement(App)));
    // jsdom reports navigator.languages = ['en-US', 'en'].
    expect(document.documentElement.lang).toBe('en');
  });

  it('cycles the theme system → light → dark, stores it and follows OS changes live', () => {
    let osDark = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', (q: string) => ({
      get matches() {
        return osDark && q.includes('dark');
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    }));
    try {
      act(() => root.render(createElement(App)));
      const html = document.documentElement;
      const toggle = container.querySelector('button.sf-theme-toggle') as HTMLButtonElement;
      expect(toggle.dataset.mode).toBe('system');
      expect(toggle.getAttribute('aria-label')).toBe('Theme: System. Click to switch to Light.');
      expect(html.dataset.theme).toBe('light');

      // System mode follows the OS while the app is open.
      act(() => {
        osDark = true;
        listeners.forEach((fn) => fn());
      });
      expect(html.dataset.theme).toBe('dark');
      expect(html.style.colorScheme).toBe('dark');

      act(() => toggle.click());
      expect(toggle.dataset.mode).toBe('light');
      expect(html.dataset.theme).toBe('light');
      act(() => toggle.click());
      expect(html.dataset.theme).toBe('dark');
      expect(localStorage.getItem(THEME_KEY)).toBe('dark');

      // An explicit mode ignores the OS.
      act(() => {
        osDark = false;
        listeners.forEach((fn) => fn());
      });
      expect(html.dataset.theme).toBe('dark');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
