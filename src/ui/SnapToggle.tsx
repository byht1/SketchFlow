import { useT } from './i18nContext.ts';

/** A horseshoe magnet (20×20, currentColor). */
const MAGNET = 'M4 3h4v7a2 2 0 0 0 4 0V3h4v7a6 6 0 0 1-12 0z M4 6.5h4 M12 6.5h4';

/**
 * "Snap to alignment guides" on/off. Self-contained (the label, tooltip and
 * pressed state come with it), so it can move into a settings menu later.
 */
export function SnapToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      className={`sf-snap-toggle${on ? ' sf-toggle-on' : ''}`}
      aria-label={t('snapToGuides')}
      aria-pressed={on}
      title={t('snapToGuidesTitle')}
      onClick={onToggle}
    >
      <svg className="sf-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d={MAGNET} />
      </svg>
    </button>
  );
}
