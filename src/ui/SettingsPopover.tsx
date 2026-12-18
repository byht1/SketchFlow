/**
 * The settings popover (⚙ in the toolbar): the formatting delays and the
 * alignment-guide switch. Same dialog as the colour picker (focus trap, Escape,
 * bottom sheet on a narrow screen), dropping down from its button.
 */
import { useId, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ColorPopover } from './ColorPopover.tsx';
import { AUTOLAYOUT_DELAYS, RECOGNIZE_DELAYS } from './formatPreferences.ts';
import { useI18n } from './i18nContext.ts';
import { SnapToggle } from './SnapToggle.tsx';

export interface SettingsValues {
  recognizeDelay: number;
  onRecognizeDelay: (ms: number) => void;
  autoLayoutDelay: number;
  onAutoLayoutDelay: (ms: number) => void;
  snapToGuides: boolean;
  onToggleSnap: () => void;
}

interface DelayChoiceProps {
  label: string;
  hint: string;
  value: number;
  choices: readonly number[];
  onChange: (ms: number) => void;
  autoFocus?: boolean;
}

/** A row of radio buttons (arrow keys move the choice, like a native radio group). */
function DelayChoice({ label, hint, value, choices, onChange, autoFocus }: DelayChoiceProps) {
  const { t, lang } = useI18n();
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const text = (ms: number) =>
    ms === 0 ? t('delayNone') : t('seconds', { n: number.format(ms / 1000) });
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = Math.max(0, choices.indexOf(value));
    const next = choices[(i + step + choices.length) % choices.length]!;
    onChange(next);
    group.current?.querySelector<HTMLElement>(`[data-ms="${next}"]`)?.focus();
  };
  return (
    <div className="sf-setting">
      <div className="sf-setting-label" id={`${id}-label`}>
        {label}
      </div>
      <div
        ref={group}
        className="sf-choice"
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        onKeyDown={onKeyDown}
      >
        {choices.map((ms) => (
          <button
            key={ms}
            type="button"
            role="radio"
            data-ms={ms}
            aria-checked={ms === value}
            tabIndex={ms === value ? 0 : -1}
            data-autofocus={autoFocus && ms === value ? true : undefined}
            onClick={() => onChange(ms)}
          >
            {text(ms)}
          </button>
        ))}
      </div>
      <p className="sf-setting-hint" id={`${id}-hint`}>
        {hint}
      </p>
    </div>
  );
}

export function SettingsPopover({
  trigger,
  onClose,
  ...v
}: SettingsValues & {
  trigger: () => HTMLElement | null;
  onClose: (returnFocus: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <ColorPopover
      anchor={() => ({ trigger: trigger(), panel: null })}
      label={t('settings')}
      title={t('settings')}
      placement="below"
      className="sf-settings"
      doneTitle={t('settingsDoneTitle')}
      onClose={(_how, returnFocus) => onClose(returnFocus)}
    >
      <DelayChoice
        label={t('recognizeDelay')}
        hint={t('recognizeDelayHint')}
        value={v.recognizeDelay}
        choices={RECOGNIZE_DELAYS}
        onChange={v.onRecognizeDelay}
        autoFocus
      />
      <DelayChoice
        label={t('autoLayoutDelay')}
        hint={t('autoLayoutDelayHint')}
        value={v.autoLayoutDelay}
        choices={AUTOLAYOUT_DELAYS}
        onChange={v.onAutoLayoutDelay}
      />
      <SnapToggle on={v.snapToGuides} onToggle={v.onToggleSnap} />
    </ColorPopover>
  );
}
