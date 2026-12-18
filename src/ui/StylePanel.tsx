import { useEffect, useRef } from 'react';
import { AUTO, MIXED, parseHexColor } from '../model/style.ts';
import type { StyleProp, StyleValue } from '../model/style.ts';
import type { MessageKey } from './i18n.ts';
import { useT } from './i18nContext.ts';
import { FILL_PRESETS, INK_PRESETS } from './palette.ts';
import type { Swatch } from './palette.ts';

const ROWS: { prop: StyleProp; name: MessageKey; presets: readonly Swatch[] }[] = [
  { prop: 'stroke', name: 'styleStroke', presets: INK_PRESETS },
  { prop: 'fill', name: 'styleFill', presets: FILL_PRESETS },
  { prop: 'text', name: 'styleText', presets: INK_PRESETS },
];

export interface StylePanelProps {
  /** The selection's properties with their values (see styleSummary). */
  summary: Partial<Record<StyleProp, StyleValue>>;
  /** Set a colour, or null for auto. */
  onChange: (prop: StyleProp, color: string | null) => void;
}

/**
 * A custom colour field. It commits on the native `change` event (when the
 * picker closes), so dragging inside the picker is one history entry, not many.
 */
function CustomColor({
  value,
  label,
  onCommit,
}: {
  value: StyleValue;
  label: string;
  onCommit: (color: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onChange = () => {
      const color = parseHexColor(el.value);
      if (color) commit.current(color);
    };
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, []);
  const color = parseHexColor(value);
  return (
    <label className={`sf-swatch sf-custom${color ? ' sf-custom-set' : ''}`} title={label}>
      <input
        ref={ref}
        type="color"
        aria-label={label}
        // Uncontrolled: the picker owns the value while open; `key` resets it on a new value.
        key={color ?? 'none'}
        defaultValue={color ?? '#000000'}
      />
      <span
        className="sf-custom-chip"
        aria-hidden="true"
        style={color ? { background: color } : undefined}
      />
    </label>
  );
}

/** Colours of the selection: line, fill and text, as far as the selected elements support them. */
export function StylePanel({ summary, onChange }: StylePanelProps) {
  const t = useT();
  const rows = ROWS.filter((r) => summary[r.prop] !== undefined);
  if (rows.length === 0) return null;
  return (
    <section className="sf-style-panel" aria-label={t('stylePanel')}>
      {rows.map(({ prop, name, presets }) => {
        const value = summary[prop]!;
        const propName = t(name);
        const isPreset = presets.some((p) => p.color === value);
        const custom = value !== AUTO && value !== MIXED && !isPreset;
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
                return (
                  <button
                    key={p.color}
                    type="button"
                    className="sf-swatch"
                    aria-pressed={value === p.color}
                    aria-label={label}
                    title={label}
                    style={{ background: p.color }}
                    onClick={() => onChange(prop, p.color)}
                  />
                );
              })}
              <CustomColor
                value={custom ? value : AUTO}
                label={t('styleCustom', { prop: propName })}
                onCommit={(c) => onChange(prop, c)}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}
