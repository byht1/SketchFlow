// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  applyTheme,
  nextThemeMode,
  parseThemeMode,
  resolveTheme,
  THEME_COLORS,
  THEME_KEY,
  THEME_MODES,
} from '../../src/ui/theme';

describe('theme', () => {
  it('has three modes, system first (the default)', () => {
    expect(THEME_MODES).toEqual(['system', 'light', 'dark']);
    expect(THEME_KEY).toBe('sketchflow:theme');
  });

  it('parses a stored mode; anything else means system', () => {
    expect(parseThemeMode('dark')).toBe('dark');
    expect(parseThemeMode('light')).toBe('light');
    expect(parseThemeMode('system')).toBe('system');
    expect(parseThemeMode('DARK')).toBe('system');
    expect(parseThemeMode('{"x":1}')).toBe('system');
    expect(parseThemeMode(null)).toBe('system');
  });

  it('resolves system from the OS preference, explicit modes as they are', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('cycles system → light → dark → system', () => {
    expect(nextThemeMode('system')).toBe('light');
    expect(nextThemeMode('light')).toBe('dark');
    expect(nextThemeMode('dark')).toBe('system');
  });

  it('applies data-theme, color-scheme and the theme-color meta', () => {
    const root = document.createElement('html');
    const meta = document.createElement('meta');
    applyTheme('dark', root, meta);
    expect(root.dataset.theme).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(meta.getAttribute('content')).toBe(THEME_COLORS.dark);
    applyTheme('light', root, null);
    expect(root.dataset.theme).toBe('light');
    expect(root.style.colorScheme).toBe('light');
  });
});
