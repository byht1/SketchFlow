/**
 * Landing page content as data. To add a feature (for example the tool panel,
 * the shape library, colours or connection points), add its title and text keys
 * to the three files in src/landing/locales and one entry here.
 */
import type { IconName } from './icons.ts';
import type { LandingKey } from './locales/en.ts';

export interface ContentItem {
  id: string;
  icon: IconName;
  title: LandingKey;
  text: LandingKey;
}

export const STEPS: readonly ContentItem[] = [
  { id: 'draw', icon: 'pen', title: 'stepDrawTitle', text: 'stepDrawText' },
  { id: 'recognized', icon: 'shapes', title: 'stepRecognizedTitle', text: 'stepRecognizedText' },
  { id: 'align', icon: 'align', title: 'stepAlignTitle', text: 'stepAlignText' },
];

export const FEATURES: readonly ContentItem[] = [
  {
    id: 'recognition',
    icon: 'chip',
    title: 'featureRecognitionTitle',
    text: 'featureRecognitionText',
  },
  { id: 'sketch', icon: 'pen', title: 'featureSketchTitle', text: 'featureSketchText' },
  { id: 'layout', icon: 'align', title: 'featureLayoutTitle', text: 'featureLayoutText' },
  { id: 'ports', icon: 'ports', title: 'featurePortsTitle', text: 'featurePortsText' },
  { id: 'guides', icon: 'guides', title: 'featureGuidesTitle', text: 'featureGuidesText' },
  { id: 'tools', icon: 'cursor', title: 'featureToolsTitle', text: 'featureToolsText' },
  { id: 'colors', icon: 'palette', title: 'featureColorsTitle', text: 'featureColorsText' },
  { id: 'history', icon: 'history', title: 'featureHistoryTitle', text: 'featureHistoryText' },
  { id: 'labels', icon: 'label', title: 'featureLabelsTitle', text: 'featureLabelsText' },
  { id: 'export', icon: 'download', title: 'featureExportTitle', text: 'featureExportText' },
  { id: 'offline', icon: 'offline', title: 'featureOfflineTitle', text: 'featureOfflineText' },
  { id: 'theme', icon: 'moon', title: 'featureThemeTitle', text: 'featureThemeText' },
  {
    id: 'languages',
    icon: 'globe',
    title: 'featureLanguagesTitle',
    text: 'featureLanguagesText',
  },
  {
    id: 'open-source',
    icon: 'code',
    title: 'featureOpenSourceTitle',
    text: 'featureOpenSourceText',
  },
];

export const LINKS = {
  editor: './app/',
  github: 'https://github.com/byht1/SketchFlow',
  license: 'https://github.com/byht1/SketchFlow/blob/main/LICENSE',
  elkjs: 'https://github.com/kieler/elkjs',
} as const;
