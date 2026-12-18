/**
 * Build-time only (runs in Node from the Vite plugin and in tests): lays out the
 * sample with the editor's real ELK layout, once per language because label
 * widths differ. The landing page receives the result as data and never loads ELK.
 */
import { layoutDiagram } from '../layout/index.ts';
import type { Diagram } from '../model/types.ts';
import { LANGUAGES } from '../ui/i18n.ts';
import type { Language } from '../ui/i18n.ts';
import { sampleLabels, sketchDiagram } from './sample.ts';

export type AlignedSamples = Record<Language, Diagram>;

export async function alignedSamples(): Promise<AlignedSamples> {
  const entries = await Promise.all(
    LANGUAGES.map(async (lang) => [lang, await layoutDiagram(sketchDiagram(sampleLabels(lang)))]),
  );
  return Object.fromEntries(entries) as AlignedSamples;
}
