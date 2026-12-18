import type { StarlightUserConfig } from '@astrojs/starlight/types';
import codeblocks from 'starlight-codeblocks';
import { fileURLToPath } from 'node:url';
import { createN0ctIntegrations, createN0ctVersioning } from './integrations.js';
import { createN0ctAstroIntegrations } from './astro-integrations.js';
import { normalizeN0ctConfig } from './config.js';
import { createN0ctanePlugin } from './plugin.js';
import { createN0ctSidebarTopics } from './sidebar-topics.js';
import { createN0ctaneCodeThemeSet } from './code-themes.js';
import { normalizeN0ctSearchConfig } from './search-ranking.js';
import type { N0ctConfig, N0ctaneOptions } from './types.js';

export type {
  N0ctBadge,
  N0ctBlogConfig,
  N0ctConfig,
  N0ctExpandedSidebarGroup,
  N0ctNativeSidebarItem,
  N0ctNormalizedConfig,
  N0ctNormalizedSidebarItem,
  N0ctaneOptions,
  N0ctSidebarTopic,
  N0ctSidebarTopicsPluginOptions,
  N0ctVersioningConfig,
  N0ctPluginOptions,
  N0ctPwaConfig,
  N0ctPwaNotificationsConfig,
  N0ctSearchConfig,
  N0ctSearchScope,
  N0ctPagefindRanking,
  N0ctTagsConfig,
} from './types.js';
export { normalizeN0ctConfig, topicToSidebar } from './config.js';
export { createN0ctIntegrations, createN0ctVersioning } from './integrations.js';
export { createN0ctSidebarTopics } from './sidebar-topics.js';
export { DEFAULT_SEARCH_PRIORITY, DEFAULT_TAG_SEARCH_WEIGHT, dedupeSearchResults, isSearchPathWithinPrefix, normalizeN0ctSearchConfig, normalizeSearchPath, rankSearchResults } from './search-ranking.js';
export { n0ctTagsSchema } from './tags.js';
export type { NormalizedN0ctSearchConfig, RankedSearchResult } from './search-ranking.js';
export { createN0ctAstroIntegrations } from './astro-integrations.js';
export { resolveN0ctThemeColors, resolveN0ctThemeConfig, generateN0ctThemeCss, generateN0ctThemeSetCss, validateN0ctThemeColors } from './theme-colors.js';
export type {
  N0ctThemeColors,
  N0ctThemeMode,
  N0ctThemePalette,
  N0ctThemeOverrides,
  N0ctThemeSemantic,
  N0ctThemeSemanticColors,
  N0ctThemeCodeOverrides,
  N0ctThemeCodePalette,
  N0ctThemeEffects,
  N0ctThemeConfig,
  N0ctThemeDefinition,
} from './types.js';

/**
 * Expand the intentionally small `n0ct.config.mjs` API into a complete
 * Starlight configuration object.
 *
 * Usage: `starlight(n0ctane(n0ctConfig))`.
 */
export function n0ctane(config: N0ctaneOptions): StarlightUserConfig {
  const normalized = normalizeN0ctConfig(config);
  const {
    sidebarTopicDisplay,
    sidebar: normalizedSidebar,
    ...starlightDefaults
  } = normalized;
  const advanced = config.starlight ?? {};
  const {
    sidebar: advancedSidebar,
    plugins: advancedPlugins,
    ...advancedStarlight
  } = advanced;
  const usesSidebarTopicsPlugin = sidebarTopicDisplay !== 'collapsible';
  if (usesSidebarTopicsPlugin && advancedSidebar !== undefined) {
    throw new Error(
      `N0ctane sidebar.topicDisplay is "${sidebarTopicDisplay}", which delegates sidebar routing to starlight-sidebar-topics. Remove starlight.sidebar or switch topicDisplay to "collapsible".`,
    );
  }
  if (usesSidebarTopicsPlugin && advancedStarlight.components?.Sidebar !== undefined) {
    throw new Error(
      `N0ctane sidebar.topicDisplay is "${sidebarTopicDisplay}", but starlight.components.Sidebar replaces the topic selector. Remove that override or switch topicDisplay to "collapsible".`,
    );
  }

  const blogConfig = config.integrations?.blog;
  const blogEnabled = blogConfig !== false;
  const blogOptions: Record<string, unknown> = blogConfig && typeof blogConfig === 'object' ? blogConfig : {};
  const blogNavigation = blogOptions.navigation ?? 'header-end';
  const hasBlogHeaderStart = blogEnabled && blogNavigation === 'header-start';
  const hasBlogHeaderEnd = blogEnabled && blogNavigation === 'header-end';
  const kbdOptions = config.integrations?.kbd;
  // Render KbdPicker through N0ctane's wrapper only when explicitly opted in.
  const hasGlobalKbdPicker = Boolean(
    kbdOptions && typeof kbdOptions === 'object' && kbdOptions.globalPicker === true,
  );

  const defaultCss = fileURLToPath(new URL('./styles/theme.css', import.meta.url));
  const interfaceCss = fileURLToPath(new URL('./styles/interface.css', import.meta.url));
  const componentsCss = fileURLToPath(new URL('./styles/components.css', import.meta.url));
  const katexCss = config.integrations?.katex
    ? fileURLToPath(import.meta.resolve('katex/dist/katex.min.css'))
    : undefined;
  const component = (name: string) => fileURLToPath(new URL(`./components/${name}.astro`, import.meta.url));
  const themeComponents: Record<string, string> = {
    // When Blog is enabled, compose its MarkdownContent override with the
    // Image Zoom runtime from the initial Starlight component map. This avoids
    // a competing late override from the upstream Image Zoom plugin.
    ...(blogEnabled && advancedStarlight.components?.MarkdownContent === undefined
      ? { MarkdownContent: component('BlogImageZoomMarkdownContent') }
      : {}),
    // Extend Starlight's native header without replacing its layout.
    SocialIcons: component('PwaSocialIcons'),
    // Blog and Versions both override ThemeSelect. The composed N0ctane
    // variants render their public components alongside the N0ctane toggle.
    // Intentional override: starlight-versions normally places VersionSelect in the header; VersionedSidebar renders its public selector in the sidebar instead.
    ThemeProvider: component('ThemeProvider'),
    ThemeSelect: component(hasBlogHeaderEnd
      ? (hasGlobalKbdPicker ? 'BlogKbdThemeSelect' : 'BlogThemeSelect')
      : (hasGlobalKbdPicker ? 'KbdThemeSelect' : 'ThemeSelect')),
    // Keep the snapshot's native Starlight header composition; customize only its title and theme control.
    SiteTitle: component(hasBlogHeaderStart ? 'BlogSiteTitle' : 'SiteTitle'),
    Footer: component(config.integrations?.quiz ? 'QuizFooter' : 'Footer'),
    Sidebar: component(config.versioning ? 'VersionedSidebar' : 'Sidebar'),
    ...(config.search !== false && advancedStarlight.pagefind !== false ? { Search: component('Search') } : {}),
  };
  // starlight-versions and starlight-llm-actions both override PageTitle.
  // Compose their public components explicitly so neither plugin silently wins.
  if (config.integrations?.llmActions !== false) {
    themeComponents.PageTitle = component(config.versioning ? 'VersionedPageTitle' : 'PageTitle');
  }

  const codeblocksOptions = config.integrations?.codeblocks && typeof config.integrations.codeblocks === 'object'
    ? config.integrations.codeblocks
    : {};
  const defaultCodeblocksOptions = Object.hasOwn(codeblocksOptions, 'only') ? {} : {
    notation: {},
    lineStates: {},
    wordDiff: {},
    shellCopy: {},
    codeTabs: { control: 'tabs' },
  };
  const enableCodeblocks = config.integrations?.codeblocks !== false && advanced.expressiveCode !== false;

  const advancedExpressiveCode = typeof advanced.expressiveCode === 'object' && advanced.expressiveCode !== null
    ? advanced.expressiveCode
    : {};
  const defaultStyleOverrides = {
    borderRadius: '0.72rem',
    borderColor: 'var(--n0ct-border)',
    borderWidth: '1px',
    codeBackground: 'var(--n0ct-code-background)',
    codeForeground: 'var(--n0ct-code-foreground)',
    codeSelectionBackground: 'var(--n0ct-code-selection-background)',
    codeFontFamily: "'Space Mono', monospace",
    codeFontSize: '0.84rem',
    codeLineHeight: '1.7',
    codePaddingInline: '1.1rem',
    focusBorder: 'var(--n0ct-border-focus)',
    frames: {
      shadowColor: 'transparent',
      frameBoxShadowCssValue: 'none',
      terminalIcon: 'none',
      terminalTitlebarDotsOpacity: '0',
      terminalTitlebarBackground: 'var(--n0ct-surface-elevated)',
      terminalTitlebarForeground: 'var(--n0ct-text-primary)',
      terminalTitlebarBorderBottomColor: 'var(--n0ct-border)',
      terminalBackground: 'var(--n0ct-code-background)',
      editorBackground: 'var(--n0ct-code-background)',
      editorActiveTabBackground: 'var(--n0ct-code-tabs-active-bg)',
      editorActiveTabForeground: 'var(--n0ct-code-tabs-active-text)',
      editorTabBarBackground: 'var(--n0ct-code-tabs-bg)',
      editorTabBarBorderColor: 'var(--n0ct-code-tabs-border)',
    },
    codeblocksWordDiff: {
      ins: 'var(--n0ct-code-diff-added-border)',
      del: 'var(--n0ct-code-diff-removed-border)',
      insBackground: 'var(--n0ct-code-diff-added-bg)',
      delBackground: 'var(--n0ct-code-diff-removed-bg)',
    },
    codeblocksLineStates: {
      error: 'var(--n0ct-danger)',
      warning: 'var(--n0ct-warning)',
      info: 'var(--n0ct-info)',
      success: 'var(--n0ct-success)',
    },
  };
  const advancedFrames = typeof advancedExpressiveCode.frames === 'object' && advancedExpressiveCode.frames !== null
    ? advancedExpressiveCode.frames
    : {};
  const advancedStyleOverrides = advancedExpressiveCode.styleOverrides ?? {};
  const advancedStyleFrames = typeof advancedStyleOverrides.frames === 'object' && advancedStyleOverrides.frames !== null
    ? advancedStyleOverrides.frames
    : {};
  const expressiveCode = (advanced.expressiveCode === false ? false : {
    ...advancedExpressiveCode,
    themes: advancedExpressiveCode.themes ?? createN0ctaneCodeThemeSet(config.theme),
    useStarlightDarkModeSwitch: advancedExpressiveCode.useStarlightDarkModeSwitch ?? false,
    useDarkModeMediaQuery: advancedExpressiveCode.useDarkModeMediaQuery ?? false,
    themeCssSelector: advancedExpressiveCode.themeCssSelector ?? ((theme: { name: string }) =>
      '[data-n0ct-code-theme="' + theme.name + '"]'),
    frames: {
      ...advancedFrames,
    },
    styleOverrides: {
      ...defaultStyleOverrides,
      ...advancedStyleOverrides,
      frames: {
        ...defaultStyleOverrides.frames,
        ...advancedStyleFrames,
      },
    },
  }) as StarlightUserConfig['expressiveCode'];

  return {
    ...starlightDefaults,
    ...advancedStarlight,
    title: config.title,
    favicon: config.favicon ?? advancedStarlight.favicon ?? '/favicon.svg',
    ...(config.description ? { description: config.description } : {}),
    ...(!usesSidebarTopicsPlugin
      ? { sidebar: advancedSidebar ?? (normalizedSidebar as StarlightUserConfig['sidebar']) }
      : {}),
    customCss: [defaultCss, interfaceCss, componentsCss, ...(katexCss ? [katexCss] : []), ...(advanced.customCss ?? [])],
    components: { ...themeComponents, ...(advanced.components ?? {}) },
    expressiveCode,
    plugins: [
      // Register before plugins that might configure or replace Expressive Code.
      ...(enableCodeblocks ? [codeblocks({
        ...defaultCodeblocksOptions,
        ...codeblocksOptions,
      } as Parameters<typeof codeblocks>[0])] : []),
      // Establish N0ctane's topic sidebar before versioning snapshots it.
      ...createN0ctSidebarTopics(config.sidebar, config.integrations),
      createN0ctanePlugin(config),
      // Run version middleware before Blog. Blog routes have their own sidebar
      // tree and must not be passed through Starlight Versions' docs sidebar
      // resolver. On ordinary docs pages, Blog leaves the versioned sidebar
      // untouched.
      ...createN0ctVersioning(config.versioning),
      ...createN0ctIntegrations(config.integrations),
      ...(advancedPlugins ?? []),
      ...(blogEnabled && advancedStarlight.components?.MarkdownContent === undefined
        ? [{
            name: 'n0ctane-image-zoom-config-audit',
            hooks: {
              'config:setup': ({ config }) => {
                console.info('[n0ctane-image-zoom-final-config]', config.components?.MarkdownContent);
              },
            },
          }]
        : []),
    ],
  };
}

/** Return the Astro integrations required by the enabled KaTeX and Mermaid features. */
export function n0ctaneAstro(config: N0ctaneOptions): import('astro').AstroIntegration[] {
  return createN0ctAstroIntegrations(config);
}

/** Identity helper for JS and TS config files with editor type inference. */
export function defineN0ctConfig<T extends N0ctConfig>(config: T): T {
  return config;
}
