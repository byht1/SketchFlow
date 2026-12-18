/**
 * Landing page build support:
 * - `virtual:landing-samples`: the before/after sample, laid out by the editor's
 *   ELK layout in Node, as plain data. The landing bundle never contains ELK.
 * - index.html: `<!--landing:head-->` and `<!--landing:body-->` are replaced with
 *   the English page (title, meta tags, all content), so it works without JS and
 *   crawlers see the real text. main.ts re-renders it in the visitor's language.
 */
import type { Plugin } from 'vite';
import { renderBody, renderHead } from '../src/landing/render.ts';
import { alignedSamples } from '../src/landing/sampleLayout.ts';
import type { AlignedSamples } from '../src/landing/sample.ts';

export const SAMPLES_ID = 'virtual:landing-samples';
const RESOLVED_SAMPLES_ID = '\0' + SAMPLES_ID;

export const HEAD_SLOT = '<!--landing:head-->';
export const BODY_SLOT = '<!--landing:body-->';

/** Fill the landing page's slots with the English page. Other HTML is unchanged. */
export function fillLandingHtml(html: string, samples: AlignedSamples): string {
  if (!html.includes(BODY_SLOT)) return html;
  return html
    .replace(HEAD_SLOT, () => renderHead('en'))
    .replace(BODY_SLOT, () => renderBody({ lang: 'en', theme: 'system' }, samples));
}

export function landingPlugin(): Plugin {
  let samples: Promise<AlignedSamples> | null = null;
  const getSamples = () => (samples ??= alignedSamples());
  return {
    name: 'sketchflow-landing',
    resolveId: (id) => (id === SAMPLES_ID ? RESOLVED_SAMPLES_ID : null),
    async load(id) {
      if (id !== RESOLVED_SAMPLES_ID) return null;
      return `export default ${JSON.stringify(await getSamples())};`;
    },
    transformIndexHtml: {
      order: 'pre',
      handler: async (html) => fillLandingHtml(html, await getSamples()),
    },
  };
}
