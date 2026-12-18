import { describe, expect, it } from 'vitest';
import { createN0ctaneCodeThemeSet } from './code-themes.js';
// @ts-ignore — the executable demo config is JavaScript and intentionally outside tsconfig's source include.
import demoConfig from '../n0ct.config.mjs';
import {
  generateN0ctThemeSetCss,
  resolveN0ctThemeConfig,
  resolveN0ctThemeColors,
  validateN0ctThemeColors,
} from './theme-colors.js';

describe('named theme palettes', () => {
  const config = {
    defaultTheme: 'github',
    themes: {
      n0ctane: {
        label: 'N0ctane',
        colors: {
          dark: { palette: { primary: '#F25CFF', accent: '#00E5FF' } },
          light: { palette: { primary: '#B72DBF', accent: '#00AFC2' } },
        },
      },
      github: {
        label: 'GitHub',
        favicon: '/favicons/github.svg',
        colors: {
          dark: { palette: { primary: '#4493F8', accent: '#3FB950' } },
          light: { palette: { primary: '#0969DA', accent: '#1A7F37' } },
        },
      },
    },
  } as const;

  it('resolves labels, palettes and the selected default theme', () => {
    const result = resolveN0ctThemeConfig(config);
    expect(result.defaultTheme).toBe('github');
    expect(result.themes.n0ctane?.label).toBe('N0ctane');
    expect(result.themes.github?.label).toBe('GitHub');
    expect(result.themes.github?.favicon).toBe('/favicons/github.svg');
    expect(result.themes.github?.colors.dark?.palette?.primary).toBe('#4493F8');
  });

  it('registers every named palette in the demo config', () => {
    const result = resolveN0ctThemeConfig(demoConfig.theme);
    expect(Object.keys(result.themes)).toEqual([
      'n0ctane', 'github', 'catppuccin', 'rose-pine', 'evergreen', 'ember', 'saffron', 'blush', 'nord', 'flexoki',
    ]);
    expect(result.themes.nord?.colors.dark?.palette?.primary).toBe('#88C0D0');
    expect(result.themes.flexoki?.colors.light?.palette?.primary).toBe('#BC5215');
    expect(result.themes.evergreen?.colors.dark?.palette?.primary).toBe('#A9C89B');
    expect(result.themes.ember?.colors.dark?.palette?.primary).toBe('#E6A18B');
    expect(result.themes.ember?.colors.dark?.palette?.surface).toBe('#231A1B');
    expect(result.themes.ember?.colors.dark?.palette?.background).toBe('#141011');
    expect(result.themes.ember?.colors.dark?.codePalette?.background).toBe('#1B1315');
    expect(result.themes.saffron?.colors.dark?.palette?.primary).toBe('#E2C27A');
    expect(result.themes.saffron?.colors.dark?.palette?.surface).toBe('#231F16');
    expect(result.themes.saffron?.colors.dark?.palette?.background).toBe('#14130C');
    expect(result.themes.saffron?.colors.dark?.codePalette?.background).toBe('#1B1810');
    expect(result.themes.blush?.colors.dark?.palette?.primary).toBe('#DDA7C4');
    expect(result.themes.blush?.colors.dark?.palette?.surface).toBe('#221A21');
    expect(result.themes.blush?.colors.dark?.palette?.background).toBe('#141015');
    expect(result.themes.blush?.colors.dark?.codePalette?.background).toBe('#1B141B');
    expect(result.themes.evergreen?.colors.dark?.palette?.surface).toBe('#16221B');
    expect(result.themes.evergreen?.colors.dark?.palette?.background).toBe('#0E1511');
    expect(result.themes.evergreen?.colors.dark?.codePalette?.background).toBe('#111A15');
    expect(result.themes.ember?.colors.light?.codePalette?.background).toBe('#FFF6F1');
    expect(result.themes).not.toHaveProperty('dracula');

    for (const id of ['evergreen', 'ember', 'saffron', 'blush'] as const) {
      expect(validateN0ctThemeColors(result.themes[id]!.colors), id).toEqual([]);
    }
  });

  it('keeps the legacy theme.colors API as the built-in N0ctane palette', () => {
    const result = resolveN0ctThemeConfig({
      colors: { dark: { palette: { primary: '#123456' } } },
    });
    expect(result.themes.n0ctane?.colors.dark?.palette?.primary).toBe('#123456');
  });

  it('rejects an unknown default theme and unsafe theme IDs', () => {
    expect(() => resolveN0ctThemeConfig({
      defaultTheme: 'missing',
      themes: { n0ctane: {} },
    })).toThrow(/does not match a key in theme.themes/);
    expect(() => resolveN0ctThemeConfig({
      themes: { 'GitHub Theme': {} },
    })).toThrow(/must start with a lowercase letter/);
  });

  it('generates separately scoped light and dark palette rules for every theme', () => {
    const css = generateN0ctThemeSetCss(config);
    expect(css).toContain(':root[data-n0ct-theme="n0ctane"]');
    expect(css).toContain(':root[data-n0ct-theme="n0ctane"][data-theme="dark"]');
    expect(css).toContain(':root[data-n0ct-theme="n0ctane"][data-theme="light"]');
    expect(css).toContain(':root[data-n0ct-theme="github"]');
    expect(css).toContain('--n0ct-primary-500: #4493F8');
    expect(css).not.toContain('brandGradient');
    expect(css).not.toContain('prefers-color-scheme');
  });

  it('applies each mode brandGradient to the brand and divider tokens', () => {
    const gradient = 'linear-gradient(110deg, #F25CFF 0%, #8C42FF 52%, #00E5FF 100%)';
    const resolved = resolveN0ctThemeColors({
      dark: { brandGradient: gradient },
    });
    expect(resolved.dark.variables['--n0ct-gradient-brand']).toBe(gradient);
    expect(resolved.dark.variables['--n0ct-gradient-divider']).toBe(gradient);
  });

  it('creates a matching pair of Expressive Code themes per named palette', () => {
    const themes = createN0ctaneCodeThemeSet(config);
    expect(themes.map((theme) => theme.name)).toEqual([
      'n0ctane-dark',
      'n0ctane-light',
      'github-dark',
      'github-light',
    ]);
    expect(themes[2]?.colors['terminal.ansiBlue']).toBeTruthy();
  });
});
