// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY_SLOT, fillLandingHtml, HEAD_SLOT } from '../../scripts/vite-plugin-landing';
import { FEATURES, LINKS, STEPS } from '../../src/landing/content';
import { landingText } from '../../src/landing/i18n';
import { ICONS } from '../../src/landing/icons';
import { renderBody, renderHead, SITE_URL } from '../../src/landing/render';
import { alignedSamples } from '../../src/landing/sampleLayout';
import { LANGUAGES } from '../../src/ui/i18n';
import { THEME_MODES } from '../../src/ui/theme';

const samples = await alignedSamples();

function page(lang: (typeof LANGUAGES)[number], theme: (typeof THEME_MODES)[number] = 'system') {
  document.body.innerHTML = renderBody({ lang, theme }, samples);
  return document.body;
}

describe('landing page content', () => {
  it('has the landmarks, one h1 and a skip link to main', () => {
    const body = page('en');
    expect(body.querySelectorAll('header')).toHaveLength(1);
    expect(body.querySelectorAll('nav[aria-label]')).toHaveLength(1);
    expect(body.querySelectorAll('main#main')).toHaveLength(1);
    expect(body.querySelectorAll('footer')).toHaveLength(1);
    expect(body.querySelectorAll('h1')).toHaveLength(1);
    expect(body.querySelector('a.lp-skip')!.getAttribute('href')).toBe('#main');
    for (const section of body.querySelectorAll('section'))
      expect(document.getElementById(section.getAttribute('aria-labelledby')!)).not.toBeNull();
  });

  it('links to the editor and to GitHub', () => {
    const hrefs = [...page('en').querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('./app/');
    expect(hrefs).toContain('https://github.com/byht1/SketchFlow');
    expect(hrefs).toContain(LINKS.elkjs);
    // External links do not leak window.opener.
    for (const a of page('en').querySelectorAll('a[href^="http"]'))
      expect(a.getAttribute('rel')).toContain('noopener');
  });

  it('renders every step and feature from the data, in each language', () => {
    for (const lang of LANGUAGES) {
      const body = page(lang);
      expect(body.querySelectorAll('.lp-steps > li')).toHaveLength(STEPS.length);
      expect(body.querySelectorAll('.lp-grid > li')).toHaveLength(FEATURES.length);
      const text = body.textContent!;
      for (const item of [...STEPS, ...FEATURES]) {
        expect(text).toContain(landingText(lang, item.title));
        expect(text).toContain(landingText(lang, item.text));
      }
      expect(text).toContain(landingText(lang, 'heroTitle'));
      expect(body.querySelector('h1')!.textContent).toBe(landingText(lang, 'heroTitle'));
    }
  });

  it('every content item has a unique id and a known icon', () => {
    for (const list of [STEPS, FEATURES]) {
      expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
      for (const item of list) expect(Object.keys(ICONS)).toContain(item.icon);
    }
  });

  it('marks the current language and theme on the controls', () => {
    const body = page('de', 'dark');
    const select = body.querySelector<HTMLSelectElement>('#lp-language')!;
    expect(select.value).toBe('de');
    expect(select.options).toHaveLength(LANGUAGES.length);
    expect(body.querySelector('label.lp-select')!.textContent).toContain('Sprache');
    const theme = body.querySelector('#lp-theme')!;
    expect(theme.textContent).toBe('Dunkel');
    expect(theme.getAttribute('aria-label')).toContain('System');
  });

  it('fills the credit link inside the translated sentence', () => {
    const footer = page('uk').querySelector('footer')!;
    expect(footer.querySelector(`a[href="${LINKS.elkjs}"]`)!.textContent).toBe('elkjs');
    expect(footer.textContent).not.toContain('{elkjs}');
  });

  it('writes the title and Open Graph tags', () => {
    const head = renderHead('en');
    expect(head).toContain(`<title>${landingText('en', 'metaTitle')}</title>`);
    expect(head).toContain(`property="og:url" content="${SITE_URL}"`);
    expect(head).toContain('property="og:description"');
    expect(head).toContain(
      'property="og:image" content="https://byht1.github.io/SketchFlow/og.png"',
    );
  });
});

describe('landing HTML slots', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

  it('index.html has both slots; the editor page has none', () => {
    expect(html).toContain(HEAD_SLOT);
    expect(html).toContain(BODY_SLOT);
    const app = readFileSync(resolve(process.cwd(), 'app/index.html'), 'utf8');
    expect(fillLandingHtml(app, samples)).toBe(app);
  });

  it('fills them with the English page', () => {
    const filled = fillLandingHtml(html, samples);
    expect(filled).not.toContain(HEAD_SLOT);
    expect(filled).not.toContain(BODY_SLOT);
    expect(filled).toContain(landingText('en', 'heroTitle'));
    expect(filled.match(/<title>/g)).toHaveLength(1);
  });
});
