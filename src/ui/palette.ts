/**
 * Preset colours of the style panel. They are stored in the diagram as they are
 * and look the same in both themes, so they are chosen to work on both:
 *
 * - INK presets (lines and text) are mid-tones with at least 3:1 contrast
 *   (WCAG for graphics and large text) against the light and the dark canvas
 *   and node fill. Body text at 4.5:1 on both a white and a near-black fill is
 *   impossible for one colour; "Auto" keeps the theme ink at 4.5:1 or more.
 * - FILL presets are soft tints. Auto text on an explicit fill uses a dark or
 *   light ink, whichever is more readable (readableTextOn), so it stays at 4.5:1+.
 *
 * tests/ui/contrast.test.ts checks these claims.
 */
import type { MessageKey } from './i18n.ts';

export interface Swatch {
  color: string;
  name: MessageKey;
}

export const INK_PRESETS: readonly Swatch[] = [
  { color: '#868e96', name: 'colorGray' },
  { color: '#e03131', name: 'colorRed' },
  { color: '#e8590c', name: 'colorOrange' },
  { color: '#ae8500', name: 'colorYellow' },
  { color: '#2f9e44', name: 'colorGreen' },
  { color: '#0c8599', name: 'colorTeal' },
  { color: '#1c7ed6', name: 'colorBlue' },
  { color: '#7950f2', name: 'colorViolet' },
];

export const FILL_PRESETS: readonly Swatch[] = [
  { color: '#f1f3f5', name: 'colorGray' },
  { color: '#ffe3e3', name: 'colorRed' },
  { color: '#ffe8cc', name: 'colorOrange' },
  { color: '#fff3bf', name: 'colorYellow' },
  { color: '#d3f9d8', name: 'colorGreen' },
  { color: '#c5f6fa', name: 'colorTeal' },
  { color: '#d0ebff', name: 'colorBlue' },
  { color: '#e5dbff', name: 'colorViolet' },
];

/**
 * Where the picker starts when a property is Auto or Mixed: the colour Auto
 * shows in each theme (tokens.css: --sf-ink, --sf-node-fill). Opening the
 * picker changes nothing until the user moves a control.
 */
export const PICKER_START: Record<'light' | 'dark', Record<'stroke' | 'fill' | 'text', string>> = {
  light: { stroke: '#1f2933', fill: '#ffffff', text: '#1f2933' },
  dark: { stroke: '#e4e7eb', fill: '#1f2228', text: '#e4e7eb' },
};
