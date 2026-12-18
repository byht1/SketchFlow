import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { splitAlpha } from '../model/color.ts';
import { AUTO, MIXED } from '../model/style.ts';
import type { StyleProp, StyleValue } from '../model/style.ts';
import { ColorPicker } from './ColorPicker.tsx';
import { ColorPopover } from './ColorPopover.tsx';
import type { CloseHow } from './ColorPopover.tsx';
import type { MessageKey } from './i18n.ts';
import { useT } from './i18nContext.ts';
import { FILL_PRESETS, INK_PRESETS } from './palette.ts';
import type { Swatch } from './palette.ts';

const ROWS: { prop: StyleProp; name: MessageKey; presets: readonly Swatch[] }[] = [
  { prop: 'stroke', name: 'styleStroke', presets: INK_PRESETS },
  { prop: 'fill', name: 'styleFill', presets: FILL_PRESETS },
  { prop: 'text', name: 'styleText', presets: INK_PRESETS },
];

/** The open picker: which property, the colour it shows and the one it started from. */
export interface PickerState {
  prop: StyleProp;
  color: string;
  initial: string;
}

export interface StylePanelProps {
  /** The selection's properties with their values (see styleSummary). */
  summary: Partial<Record<StyleProp, StyleValue>>;
  /** Set a colour (a preset or Auto), or null for auto. One history entry. */
  onChange: (prop: StyleProp, color: string | null) => void;
  picker: PickerState | null;
  onOpenPicker: (prop: StyleProp) => void;
  /** A live change inside the picker (previewed, not in history yet). */
  onPickerChange: (color: string) => void;
  onClosePicker: (how: CloseHow) => void;
  myColors: readonly string[];
  onRemoveMyColor: (color: string) => void;
}

/** Same colour, ignoring the alpha: a fill preset stays pressed when its alpha was kept. */
const sameHue = (a: string, b: string) =>
  a.startsWith('#') && b.startsWith('#') && splitAlpha(a).hex === splitAlpha(b).hex;

/** Colours of the selection: line, fill and text, as far as the selected elements support them. */
export function StylePanel({
  summary,
  onChange,
  picker,
  onOpenPicker,
  onPickerChange,
  onClosePicker,
  myColors,
  onRemoveMyColor,
}: StylePanelProps) {
  const t = useT();
  const panelRef = useRef<HTMLElement>(null);
  const triggers = useRef<Partial<Record<StyleProp, HTMLButtonElement | null>>>({});
  const rows = ROWS.filter((r) => summary[r.prop] !== undefined);
  if (rows.length === 0) return null;
  const openRow = picker ? ROWS.find((r) => r.prop === picker.prop) : undefined;

  const close = (how: CloseHow, returnFocus: boolean) => {
    const trigger = picker ? triggers.current[picker.prop] : null;
    onClosePicker(how);
    if (returnFocus) trigger?.focus();
  };

  return (
    <section ref={panelRef} className="sf-style-panel" aria-label={t('stylePanel')}>
      {rows.map(({ prop, name, presets }) => {
        const value = summary[prop]!;
        const propName = t(name);
        const explicit = value !== AUTO && value !== MIXED;
        const isPreset = presets.some((p) => p.color === value);
        const custom = explicit && !isPreset;
        const open = picker?.prop === prop;
        // While the picker is open the trigger shows its live colour.
        const chip = open ? picker.color : custom ? value : null;
        return (
          <div key={prop} className="sf-style-row" role="group" aria-label={propName}>
            <span className="sf-style-name">
              {propName}
              {value === MIXED && <span className="sf-style-mixed"> · {t('styleMixed')}</span>}
            </span>
            <div className="sf-swatches">
              <button
                type="button"
                className="sf-swatch sf-swatch-auto"
                aria-pressed={value === AUTO}
                title={t('styleAutoTitle', { prop: propName })}
                aria-label={t('styleAutoTitle', { prop: propName })}
                onClick={() => onChange(prop, null)}
              >
                {t('styleAuto')}
              </button>
              {presets.map((p) => {
                const label = t('styleSwatch', { prop: propName, color: t(p.name) });
                const pressed = prop === 'fill' ? sameHue(value, p.color) : value === p.color;
                return (
                  <button
                    key={p.color}
                    type="button"
                    className="sf-swatch"
                    aria-pressed={pressed}
                    aria-label={label}
                    title={label}
                    style={{ background: p.color }}
                    onClick={() => onChange(prop, p.color)}
                  />
                );
              })}
              <button
                ref={(el) => {
                  triggers.current[prop] = el;
                }}
                type="button"
                className={`sf-swatch sf-custom${chip ? ' sf-custom-set sf-checker' : ''}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={t('styleCustom', { prop: propName })}
                title={t('styleCustom', { prop: propName })}
                style={chip ? ({ '--sf-chip': chip } as CSSProperties) : undefined}
                onClick={() => (open ? close('commit', false) : onOpenPicker(prop))}
              >
                {chip ? (
                  <span className="sf-custom-chip" aria-hidden="true" />
                ) : (
                  <svg viewBox="0 0 12 12" className="sf-custom-plus" aria-hidden="true">
                    <path d="M6 2v8M2 6h8" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        );
      })}
      {picker && openRow && (
        <ColorPopover
          anchor={() => ({
            trigger: triggers.current[picker.prop] ?? null,
            panel: panelRef.current,
          })}
          label={t('pickerDialog', { prop: t(openRow.name) })}
          title={t(openRow.name)}
          onClose={close}
        >
          <ColorPicker
            color={picker.color}
            initial={picker.initial}
            onChange={onPickerChange}
            myColors={myColors}
            onRemoveMyColor={onRemoveMyColor}
          />
        </ColorPopover>
      )}
    </section>
  );
}
