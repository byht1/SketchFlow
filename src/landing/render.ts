/**
 * The landing page as HTML strings (pure, no DOM). The Vite plugin renders it in
 * English into index.html at build time, so the page works and reads well without
 * JavaScript; main.ts re-renders it in the visitor's language and theme.
 */
import { escapeXml as esc } from '../export/xml.ts';
import { LANGUAGE_NAMES, LANGUAGES, translate } from '../ui/i18n.ts';
import type { Language } from '../ui/i18n.ts';
import { nextThemeMode } from '../ui/theme.ts';
import type { ThemeMode } from '../ui/theme.ts';
import { FEATURES, LINKS, STEPS } from './content.ts';
import type { ContentItem } from './content.ts';
import { landingText } from './i18n.ts';
import type { LandingKey } from './i18n.ts';
import { icon } from './icons.ts';
import type { IconName } from './icons.ts';
import { alignedSvg, sketchSvg } from './illustration.ts';
import { sampleLabels, sketchDiagram } from './sample.ts';
import type { AlignedSamples } from './sample.ts';

/** Absolute address of the published site (for crawlers: canonical URL, og:image). */
export const SITE_URL = 'https://byht1.github.io/SketchFlow/';

/** Preview image for link cards (public/og.png, made by `npm run og`). Must be absolute. */
export const OG_IMAGE_URL = `${SITE_URL}og.png`;

export interface LandingState {
  lang: Language;
  theme: ThemeMode;
}

const THEME_ICON: Record<ThemeMode, IconName> = { system: 'system', light: 'sun', dark: 'moon' };
const THEME_LABEL = { system: 'themeSystem', light: 'themeLight', dark: 'themeDark' } as const;

const external = (href: string, inner: string, cls = ''): string =>
  `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}" rel="noopener">${inner}</a>`;

/** `<title>` and the meta tags that depend on the language. */
export function renderHead(lang: Language): string {
  const t = (key: LandingKey) => esc(landingText(lang, key));
  return [
    `<title>${t('metaTitle')}</title>`,
    `<meta name="description" content="${t('metaDescription')}" />`,
    `<link rel="canonical" href="${SITE_URL}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="SketchFlow" />`,
    `<meta property="og:url" content="${SITE_URL}" />`,
    `<meta property="og:title" content="${t('metaTitle')}" />`,
    `<meta property="og:description" content="${t('metaDescription')}" />`,
    `<meta property="og:image" content="${OG_IMAGE_URL}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${t('illustrationAlignedAlt')}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
}

function controls({ lang, theme }: LandingState): string {
  const next = nextThemeMode(theme);
  const themeTitle = translate(lang, 'themeTitle', {
    mode: translate(lang, THEME_LABEL[theme]),
    next: translate(lang, THEME_LABEL[next]),
  });
  const options = LANGUAGES.map(
    (code) =>
      `<option value="${code}"${code === lang ? ' selected' : ''} lang="${code}">${esc(LANGUAGE_NAMES[code])}</option>`,
  ).join('');
  return `<div class="lp-controls">
        <label class="lp-select">${icon('globe')}<span class="lp-sr">${esc(translate(lang, 'language'))}</span><select id="lp-language" data-action="language">${options}</select></label>
        <button type="button" class="lp-button lp-button--ghost" id="lp-theme" data-action="theme" title="${esc(themeTitle)}" aria-label="${esc(themeTitle)}">${icon(THEME_ICON[theme])}<span>${esc(translate(lang, THEME_LABEL[theme]))}</span></button>
      </div>`;
}

const card = (lang: Language, item: ContentItem, tag: 'h3'): string =>
  `<${tag}>${icon(item.icon)}<span>${esc(landingText(lang, item.title))}</span></${tag}><p>${esc(landingText(lang, item.text))}</p>`;

function demo(lang: Language, samples: AlignedSamples): string {
  const t = (key: LandingKey) => esc(landingText(lang, key));
  const sketch = sketchSvg(sketchDiagram(sampleLabels(lang)), {
    id: 'lp-sketch',
    title: landingText(lang, 'illustrationSketchAlt'),
  });
  const aligned = alignedSvg(samples[lang], {
    id: 'lp-aligned',
    title: landingText(lang, 'illustrationAlignedAlt'),
  });
  return `<section class="lp-demo" id="demo" aria-labelledby="demo-title" data-play>
        <div class="lp-demo-head">
          <h2 id="demo-title">${t('illustrationTitle')}</h2>
          <button type="button" class="lp-button lp-button--ghost lp-replay" data-action="replay">${t('illustrationReplay')}</button>
        </div>
        <div class="lp-demo-panels">
          <figure class="lp-panel lp-panel--sketch">${sketch}<figcaption>${t('illustrationSketch')}</figcaption></figure>
          <div class="lp-demo-arrow" aria-hidden="true">${icon('arrow')}</div>
          <figure class="lp-panel lp-panel--aligned">${aligned}<figcaption>${t('illustrationAligned')}</figcaption></figure>
        </div>
      </section>`;
}

/** Everything inside <body>. */
export function renderBody(state: LandingState, samples: AlignedSamples): string {
  const { lang } = state;
  const t = (key: LandingKey) => esc(landingText(lang, key));
  const steps = STEPS.map((s) => `<li class="lp-card">${card(lang, s, 'h3')}</li>`).join('');
  const features = FEATURES.map(
    (f) => `<li class="lp-card" data-feature="${esc(f.id)}">${card(lang, f, 'h3')}</li>`,
  ).join('');
  const elkjs = external(LINKS.elkjs, 'elkjs');
  return `<a class="lp-skip" href="#main">${t('skipToContent')}</a>
    <header class="lp-header">
      <div class="lp-wrap lp-header-row">
        <a class="lp-brand" href="./">${icon('logo', 'lp-logo')}<span>SketchFlow</span></a>
        <nav class="lp-nav" aria-label="${t('navLabel')}">
          <a href="#how">${t('navHowItWorks')}</a>
          <a href="#features">${t('navFeatures')}</a>
          ${external(LINKS.github, t('ctaGithub'))}
        </nav>
        ${controls(state)}
      </div>
    </header>
    <main id="main" class="lp-wrap" tabindex="-1">
      <section class="lp-hero" aria-labelledby="hero-title">
        <h1 id="hero-title">${t('heroTitle')}</h1>
        <p class="lp-lead">${t('heroLead')}</p>
        <div class="lp-cta">
          <a class="lp-button lp-button--primary" href="${LINKS.editor}">${t('ctaOpen')}${icon('arrow')}</a>
          ${external(LINKS.github, `${icon('github')}${t('ctaGithub')}`, 'lp-button lp-button--secondary')}
        </div>
        <p class="lp-note">${t('ctaNote')}</p>
      </section>
      ${demo(lang, samples)}
      <section class="lp-section" id="how" aria-labelledby="how-title">
        <h2 id="how-title">${t('stepsTitle')}</h2>
        <ol class="lp-steps">${steps}</ol>
      </section>
      <section class="lp-section" id="features" aria-labelledby="features-title">
        <h2 id="features-title">${t('featuresTitle')}</h2>
        <ul class="lp-grid">${features}</ul>
      </section>
      <section class="lp-section lp-compare" aria-labelledby="compare-title">
        <h2 id="compare-title">${t('compareTitle')}</h2>
        <p>${t('compareText')}</p>
        <a class="lp-button lp-button--primary" href="${LINKS.editor}">${t('ctaOpen')}${icon('arrow')}</a>
      </section>
    </main>
    <footer class="lp-footer">
      <div class="lp-wrap lp-footer-row">
        <p>${external(LINKS.license, t('footerLicense'))}</p>
        <p>${external(LINKS.github, t('footerSource'))}</p>
        <p>${t('footerCredit').replace('{elkjs}', elkjs)}</p>
      </div>
    </footer>`;
}
