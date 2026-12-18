/**
 * The colour picker body: a saturation/brightness area, hue and opacity
 * sliders, a before/after swatch, hex and opacity fields, an eyedropper (where
 * the browser has one) and "My colors". Every control works with a mouse,
 * touch, a pen and the keyboard (arrow keys move the handles; Shift moves 10x).
 *
 * The picker is controlled by `color` (stored form, see model/color.ts) and
 * reports every change with `onChange`; the caller previews and commits.
 */
import { useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import {
  alphaToPercent,
  hsvaToColor,
  parseRgba,
  percentToAlpha,
  rgbaToHsva,
  splitAlpha,
  withAlpha,
} from '../model/color.ts';
import type { Hsva } from '../model/color.ts';
import { useT } from './i18nContext.ts';

interface EyeDropperResult {
  sRGBHex: string;
}
interface EyeDropperApi {
  open: () => Promise<EyeDropperResult>;
}
type EyeDropperCtor = new () => EyeDropperApi;

/** The browser's EyeDropper (Chromium), or null. */
const eyeDropper = (): EyeDropperCtor | null =>
  typeof window !== 'undefined'
    ? ((window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper ?? null)
    : null;

const toHsva = (color: string): Hsva => rgbaToHsva(parseRgba(color) ?? { r: 0, g: 0, b: 0, a: 1 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** `rgb(r, g, b)` as some EyeDropper versions return it, else the hex as it is. */
function eyedropperColor(value: string): string | null {
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  if (rgb) {
    const hex = (i: number) => Number(rgb[i]).toString(16).padStart(2, '0');
    return `#${hex(1)}${hex(2)}${hex(3)}`;
  }
  return parseRgba(value) ? value : null;
}

/** Fractions (0–1) of a pointer inside `el`. */
function fractions(el: HTMLElement, e: ReactPointerEvent): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return {
    x: r.width > 0 ? clamp((e.clientX - r.left) / r.width, 0, 1) : 0,
    y: r.height > 0 ? clamp((e.clientY - r.top) / r.height, 0, 1) : 0,
  };
}

/** Pointer handlers that report the pointer position while it is pressed. */
function dragHandlers(onMove: (f: { x: number; y: number }) => void) {
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const el = e.currentTarget;
      el.setPointerCapture?.(e.pointerId);
      el.focus();
      onMove(fractions(el, e));
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
      onMove(fractions(e.currentTarget, e));
    },
  };
}

/** Arrow/Page/Home/End keys as a step for a 1-D slider; null for other keys. */
function sliderStep(
  e: ReactKeyboardEvent,
  small: number,
  big: number,
): number | 'min' | 'max' | null {
  const step = e.shiftKey ? big : small;
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return step;
    case 'ArrowLeft':
    case 'ArrowDown':
      return -step;
    case 'PageUp':
      return big;
    case 'PageDown':
      return -big;
    case 'Home':
      return 'min';
    case 'End':
      return 'max';
    default:
      return null;
  }
}

/** The "Hex" field: shows #rrggbb, accepts 3/4/6/8 digits; Enter or leaving the field applies. */
function HexField({ color, onApply }: { color: string; onApply: (c: string) => void }) {
  const t = useT();
  const { hex, alpha } = splitAlpha(color);
  const shown = hex.slice(1);
  const [text, setText] = useState(shown);
  const [textFor, setTextFor] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  if (textFor !== shown) {
    setTextFor(shown);
    setText(shown);
    setInvalid(false);
  }
  const apply = (): boolean => {
    const digits = text.trim().replace(/^#/, '');
    const parsed = parseRgba(digits);
    if (!parsed) {
      setInvalid(digits !== shown);
      return false;
    }
    // Without alpha digits the current opacity stays.
    const withOwnAlpha = digits.length === 4 || digits.length === 8;
    const next = withAlpha(`#${digits}`, withOwnAlpha ? parsed.a : alpha);
    setInvalid(false);
    onApply(next);
    return true;
  };
  return (
    <label className="sf-picker-field sf-picker-hex">
      <span className="sf-picker-caption">{t('pickerHex')}</span>
      <span className="sf-picker-input-wrap">
        <span className="sf-picker-prefix" aria-hidden="true">
          #
        </span>
        <input
          type="text"
          inputMode="text"
          spellCheck={false}
          autoComplete="off"
          maxLength={9}
          value={text}
          aria-invalid={invalid || undefined}
          title={invalid ? t('pickerHexInvalid') : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              apply();
            }
          }}
          onBlur={() => {
            if (!apply()) {
              setText(shown);
              setInvalid(false);
            }
          }}
        />
      </span>
    </label>
  );
}

/** The opacity field in whole percent; Enter or leaving the field applies. */
function OpacityField({ percent, onApply }: { percent: number; onApply: (p: number) => void }) {
  const t = useT();
  const shown = String(percent);
  const [text, setText] = useState(shown);
  const [textFor, setTextFor] = useState(shown);
  if (textFor !== shown) {
    setTextFor(shown);
    setText(shown);
  }
  const apply = () => {
    const n = Number(text.trim().replace('%', ''));
    if (text.trim() === '' || !Number.isFinite(n)) setText(shown);
    else onApply(clamp(Math.round(n), 0, 100));
  };
  return (
    <label className="sf-picker-field sf-picker-opacity">
      <span className="sf-picker-caption">{t('pickerOpacity')}</span>
      <span className="sf-picker-input-wrap">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              apply();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const step = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
              onApply(clamp(percent + step, 0, 100));
            }
          }}
          onBlur={apply}
        />
        <span className="sf-picker-suffix" aria-hidden="true">
          %
        </span>
      </span>
    </label>
  );
}

const describeColor = (color: string): string => {
  const { hex, alpha } = splitAlpha(color);
  return alpha < 1 ? `${hex} · ${alphaToPercent(alpha)} %` : hex;
};

export interface ColorPickerProps {
  /** The colour shown (stored form). */
  color: string;
  /** The colour before this session, for the before/after swatch. */
  initial: string;
  onChange: (color: string) => void;
  myColors: readonly string[];
  onRemoveMyColor: (color: string) => void;
}

export function ColorPicker({
  color,
  initial,
  onChange,
  myColors,
  onRemoveMyColor,
}: ColorPickerProps) {
  const t = useT();
  // HSV is the picker's own state: it keeps the hue of a grey and the
  // saturation of black, which the stored colour cannot hold.
  const [hsva, setHsva] = useState(() => toHsva(color));
  const [synced, setSynced] = useState(color);
  if (synced !== color) {
    setSynced(color);
    if (hsvaToColor(hsva) !== color) setHsva(toHsva(color));
  }

  const update = (next: Hsva) => {
    const c = hsvaToColor(next);
    setHsva(next);
    setSynced(c);
    if (c !== color) onChange(c);
  };
  const setColor = (c: string) => {
    if (c === color) return;
    setHsva(toHsva(c));
    setSynced(c);
    onChange(c);
  };

  const opaque = hsvaToColor({ ...hsva, a: 1 });
  const pureHue = hsvaToColor({ h: hsva.h, s: 100, v: 100, a: 1 });
  const percent = alphaToPercent(hsva.a);
  const s = Math.round(hsva.s);
  const v = Math.round(hsva.v);
  const h = Math.round(hsva.h);

  const onAreaKey = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    let { s: ns, v: nv } = hsva;
    if (e.key === 'ArrowLeft') ns -= step;
    else if (e.key === 'ArrowRight') ns += step;
    else if (e.key === 'ArrowUp') nv += step;
    else if (e.key === 'ArrowDown') nv -= step;
    else return;
    e.preventDefault();
    update({ ...hsva, s: clamp(Math.round(ns), 0, 100), v: clamp(Math.round(nv), 0, 100) });
  };
  const onHueKey = (e: ReactKeyboardEvent) => {
    const step = sliderStep(e, 1, 10);
    if (step === null) return;
    e.preventDefault();
    const nh = step === 'min' ? 0 : step === 'max' ? 359 : clamp(Math.round(hsva.h) + step, 0, 359);
    update({ ...hsva, h: nh });
  };
  const onAlphaKey = (e: ReactKeyboardEvent) => {
    const step = sliderStep(e, 1, 10);
    if (step === null) return;
    e.preventDefault();
    const np = step === 'min' ? 0 : step === 'max' ? 100 : clamp(percent + step, 0, 100);
    update({ ...hsva, a: percentToAlpha(np) });
  };

  const Dropper = eyeDropper();
  const pickFromScreen = async () => {
    if (!Dropper) return;
    try {
      const result = await new Dropper().open();
      const picked = eyedropperColor(result.sRGBHex);
      if (picked) setColor(withAlpha(picked, hsva.a));
    } catch {
      // Cancelled (Escape) or not allowed: nothing changes.
    }
  };

  const vars = {
    '--sf-picker-hue': pureHue,
    '--sf-picker-opaque': opaque,
    '--sf-picker-color': color,
    '--sf-picker-initial': initial,
  } as CSSProperties;

  return (
    <div className="sf-picker" style={vars}>
      <div
        className="sf-picker-area"
        role="slider"
        tabIndex={0}
        aria-label={t('pickerArea')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={s}
        aria-valuetext={t('pickerAreaValue', { s, v })}
        data-autofocus=""
        onKeyDown={onAreaKey}
        {...dragHandlers(({ x, y }) =>
          update({ ...hsva, s: Math.round(x * 100), v: Math.round((1 - y) * 100) }),
        )}
      >
        <span
          className="sf-picker-handle"
          style={{ left: `${hsva.s}%`, top: `${100 - hsva.v}%` }}
          aria-hidden="true"
        />
      </div>

      <div className="sf-picker-controls">
        {Dropper && (
          <button
            type="button"
            className="sf-picker-icon-button"
            aria-label={t('pickerEyedropper')}
            title={t('pickerEyedropper')}
            onClick={() => void pickFromScreen()}
          >
            <svg viewBox="0 0 20 20" className="sf-icon" aria-hidden="true">
              <path d="M13.5 3.5a2.1 2.1 0 0 1 3 3l-1.8 1.8 .9.9-1.4 1.4-.9-.9-6.1 6.1H4.5v-2.7l6.1-6.1-.9-.9 1.4-1.4.9.9z" />
            </svg>
          </button>
        )}
        <div className="sf-picker-sliders">
          <div
            className="sf-picker-slider sf-picker-hue"
            role="slider"
            tabIndex={0}
            aria-label={t('pickerHue')}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={h}
            aria-valuetext={`${h}°`}
            onKeyDown={onHueKey}
            {...dragHandlers(({ x }) => update({ ...hsva, h: Math.round(x * 359) }))}
          >
            <span
              className="sf-picker-handle sf-picker-handle-hue"
              style={{ left: `${(hsva.h / 359) * 100}%` }}
              aria-hidden="true"
            />
          </div>
          <div
            className="sf-picker-slider sf-picker-alpha"
            role="slider"
            tabIndex={0}
            aria-label={t('pickerOpacity')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}%`}
            onKeyDown={onAlphaKey}
            {...dragHandlers(({ x }) => update({ ...hsva, a: percentToAlpha(x * 100) }))}
          >
            <span className="sf-picker-alpha-fill" aria-hidden="true" />
            <span
              className="sf-picker-handle sf-picker-handle-alpha"
              style={{ left: `${percent}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
        <div className="sf-picker-compare">
          <button
            type="button"
            className="sf-picker-before sf-checker"
            aria-label={t('pickerBefore', { color: describeColor(initial) })}
            title={t('pickerBefore', { color: describeColor(initial) })}
            onClick={() => setColor(initial)}
          >
            <span style={{ background: initial }} />
          </button>
          <span
            className="sf-picker-after sf-checker"
            role="img"
            aria-label={t('pickerAfter', { color: describeColor(color) })}
            title={t('pickerAfter', { color: describeColor(color) })}
          >
            <span style={{ background: color }} />
          </span>
        </div>
      </div>

      <div className="sf-picker-fields">
        <HexField color={color} onApply={setColor} />
        <OpacityField
          percent={percent}
          onApply={(p) => update({ ...hsva, a: percentToAlpha(p) })}
        />
      </div>

      <div className="sf-picker-mine" role="group" aria-label={t('myColors')}>
        <span className="sf-picker-caption">{t('myColors')}</span>
        {myColors.length === 0 ? (
          <p className="sf-picker-empty">{t('myColorsEmpty')}</p>
        ) : (
          <div className="sf-picker-mine-list">
            {myColors.map((c) => {
              const name = describeColor(c);
              return (
                <span key={c} className="sf-picker-mine-item">
                  <button
                    type="button"
                    className="sf-picker-mine-swatch sf-checker"
                    aria-label={t('myColorUse', { color: name })}
                    aria-pressed={c === color}
                    title={t('myColorTitle', { color: name })}
                    onClick={() => setColor(c)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onRemoveMyColor(c);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        onRemoveMyColor(c);
                      }
                    }}
                  >
                    <span style={{ background: c }} />
                  </button>
                  <button
                    type="button"
                    className="sf-picker-mine-remove"
                    tabIndex={-1}
                    aria-label={t('myColorRemove', { color: name })}
                    title={t('myColorRemove', { color: name })}
                    onClick={() => onRemoveMyColor(c)}
                  >
                    <svg viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
                    </svg>
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
