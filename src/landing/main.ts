/**
 * Landing page runtime: no React, no ELK. Renders the page in the stored or
 * browser language, applies the theme, and handles the language select, the
 * theme button and the illustration replay.
 */
import samples from 'virtual:landing-samples';
import { registerServiceWorker } from '../shared/serviceWorker.ts';
import { browserStorage } from '../storage/autosave.ts';
import { readPreference, writePreference } from '../storage/preferences.ts';
import { initialLanguage, LANGUAGE_KEY, parseLanguage } from '../ui/i18n.ts';
import {
  applyTheme,
  DARK_QUERY,
  nextThemeMode,
  parseThemeMode,
  resolveTheme,
  THEME_KEY,
} from '../ui/theme.ts';
import { landingText } from './i18n.ts';
import { renderBody } from './render.ts';
import type { LandingState } from './render.ts';
import './landing.css';

const storage = browserStorage();
const root = document.documentElement;
const darkQuery = window.matchMedia?.(DARK_QUERY) ?? null;

const state: LandingState = {
  lang: initialLanguage(
    readPreference(storage, LANGUAGE_KEY),
    navigator.languages?.length ? navigator.languages : [navigator.language],
  ),
  theme: parseThemeMode(readPreference(storage, THEME_KEY)),
};

function applyState(): void {
  applyTheme(
    resolveTheme(state.theme, darkQuery?.matches ?? false),
    root,
    document.querySelector('meta[name="theme-color"]'),
  );
  root.lang = state.lang;
  document.title = landingText(state.lang, 'metaTitle');
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', landingText(state.lang, 'metaDescription'));
}

/** Re-render the body, keeping keyboard focus on the control that caused it. */
function render(): void {
  const focused = document.activeElement?.id;
  document.body.innerHTML = renderBody(state, samples);
  applyState();
  if (focused) document.getElementById(focused)?.focus();
}

document.addEventListener('change', (event) => {
  const target = event.target as HTMLElement;
  if (target.dataset.action !== 'language') return;
  const lang = parseLanguage((target as HTMLSelectElement).value);
  if (!lang) return;
  writePreference(storage, LANGUAGE_KEY, lang);
  state.lang = lang;
  render();
});

document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (button?.dataset.action === 'theme') {
    state.theme = nextThemeMode(state.theme);
    writePreference(storage, THEME_KEY, state.theme);
    render();
  } else if (button?.dataset.action === 'replay') {
    const demo = document.getElementById('demo');
    if (!demo) return;
    demo.removeAttribute('data-play');
    void demo.offsetWidth; // restart the CSS animations
    demo.setAttribute('data-play', '');
  }
});

// Follow the OS theme while in "system" mode.
darkQuery?.addEventListener('change', applyState);

// The HTML ships in English with the default theme; skip the re-render when that
// is already right, so the illustration animation is not restarted.
if (state.lang !== 'en' || state.theme !== 'system') render();
else applyState();
root.removeAttribute('data-lang-pending');

registerServiceWorker('./');
