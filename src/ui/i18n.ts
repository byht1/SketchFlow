/**
 * Tiny i18n: one dictionary per locale, chosen from `navigator.language`.
 * Default is English. All UI strings go through `t(key)`.
 */
const en = {
  appName: 'SketchFlow',
  hint: 'Draw a box, circle, diamond, line or arrow',
  clear: 'Clear',
  clearTitle: 'Remove everything from the canvas',
  canvasLabel: 'Drawing canvas',
  recordTitle: 'Record strokes',
  recordKind: 'Expected kind',
  recordCount: 'Recorded',
  recordLast: 'Last stroke',
  recordDownload: 'Download JSON',
  recordReset: 'Reset',
  recordHint: 'Alt+R toggles this panel',
  kindRectangle: 'rectangle',
  kindEllipse: 'ellipse',
  kindDiamond: 'diamond',
  kindLine: 'line',
  kindArrow: 'arrow',
  kindArrowhead: 'arrowhead',
  kindUnknown: 'unknown',
} as const;

export type MessageKey = keyof typeof en;
export type Locale = 'en' | 'uk';

const uk: Record<MessageKey, string> = {
  appName: 'SketchFlow',
  hint: 'Намалюйте прямокутник, коло, ромб, лінію або стрілку',
  clear: 'Очистити',
  clearTitle: 'Прибрати все з полотна',
  canvasLabel: 'Полотно для малювання',
  recordTitle: 'Запис штрихів',
  recordKind: 'Очікуваний тип',
  recordCount: 'Записано',
  recordLast: 'Останній штрих',
  recordDownload: 'Завантажити JSON',
  recordReset: 'Скинути',
  recordHint: 'Alt+R вмикає і вимикає цю панель',
  kindRectangle: 'прямокутник',
  kindEllipse: 'еліпс',
  kindDiamond: 'ромб',
  kindLine: 'лінія',
  kindArrow: 'стрілка',
  kindArrowhead: 'наконечник',
  kindUnknown: 'невідомо',
};

export const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, uk };

export function pickLocale(language: string | undefined): Locale {
  return language?.toLowerCase().startsWith('uk') ? 'uk' : 'en';
}

export const translate = (locale: Locale, key: MessageKey): string => dictionaries[locale][key];

const currentLocale: Locale = pickLocale(
  typeof navigator === 'undefined' ? undefined : navigator.language,
);

export const locale = (): Locale => currentLocale;

export const t = (key: MessageKey): string => translate(currentLocale, key);
