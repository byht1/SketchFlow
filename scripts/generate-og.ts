/**
 * Writes public/og.png (1200×630), the Open Graph preview image: the name, the
 * tagline and the landing page's before/after sample in the light palette.
 * Run with `npm run og` after changing the sample or the tagline; commit the PNG.
 * Rendered with resvg and the system fonts, so the text may differ slightly
 * between machines; the drawing itself is deterministic.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { escapeXml } from '../src/export/xml.ts';
import { landingText } from '../src/landing/i18n.ts';
import { alignedSvg, sketchSvg } from '../src/landing/illustration.ts';
import { sampleLabels, sketchDiagram } from '../src/landing/sample.ts';
import { alignedSamples } from '../src/landing/sampleLayout.ts';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

// The light theme tokens (src/ui/tokens.css), as plain colours for resvg.
const STYLE = `
  text { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; fill: #1f2933; }
  .sf-ill-hand { fill: #52606d; }
  .sf-ill-pencil { fill: none; stroke: #2563eb; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .sf-ill-node { fill: #ffffff; stroke: #1f2933; stroke-width: 2; }
  .sf-ill-edge { fill: none; stroke: #1f2933; stroke-width: 2; stroke-linejoin: round; }
  .sf-ill-head { fill: #1f2933; }
  .sf-ill-label-bg { fill: #ffffff; }
  .panel { fill: #ffffff; stroke: #e4e7eb; stroke-width: 2; }
`;

/** Place an illustration's <svg> in a box (its viewBox scales it to fit). */
const fit = (svg: string, x: number, y: number, w: number, h: number): string =>
  svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" `);

export async function ogSvg(): Promise<string> {
  const samples = await alignedSamples();
  const sketch = sketchSvg(sketchDiagram(sampleLabels('en')), { id: 'og-s', title: 'Sketch' });
  const aligned = alignedSvg(samples.en, { id: 'og-a', title: 'Aligned' });
  const tagline = escapeXml(landingText('en', 'heroTitle'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
<style>${STYLE}</style>
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="#fbfbf9"/>
<text x="64" y="104" font-size="60" font-weight="700">SketchFlow</text>
<text x="64" y="156" font-size="28" fill="#52606d" style="fill:#52606d">${tagline}</text>
<rect class="panel" x="64" y="196" width="500" height="380" rx="16"/>
<rect class="panel" x="636" y="196" width="500" height="380" rx="16"/>
${fit(sketch, 84, 216, 460, 340)}
<path d="M580 386 h40 m-12 -12 l12 12 l-12 12" fill="none" stroke="#52606d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
${fit(aligned, 656, 216, 460, 340)}
</svg>`;
}

async function main(): Promise<void> {
  const png = new Resvg(await ogSvg(), { font: { loadSystemFonts: true } }).render().asPng();
  const out = resolve(import.meta.dirname, '../public/og.png');
  writeFileSync(out, png);
  console.log(`Wrote ${out} (${png.length} bytes)`);
}

await main();
