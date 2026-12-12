import icon from 'astro-icon';
import tailwindcss from '@tailwindcss/vite';
import type { StarlightPlugin } from '@astrojs/starlight/types';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { N0ctConfig } from './types.js';
import { generateN0ctThemeSetCss, resolveN0ctThemeConfig, validateN0ctThemeColors } from './theme-colors.js';
import { createRemarkCodeFilenamesIntegration } from './remark-code-filenames.js';
import { createN0ctPwaIntegration } from './pwa.js';
import { createN0ctPwaNotificationsSetup } from './pwa-notifications.js';
import { normalizeN0ctSearchConfig } from './search-ranking.js';

const safeLength = (value: string) => {
  const match = /^(\d+(?:\.\d+)?)(px|rem|em|vw|vh|%)$/.exec(value);
  return Boolean(match && Number(match[1]) > 0);
};

function tokenStyles(config: N0ctConfig) {
  const theme = config.theme ?? {};
  for (const [key, value] of Object.entries({
    contentWidth: theme.contentWidth,
    sidebarWidth: theme.sidebarWidth,
  })) {
    if (value !== undefined && !safeLength(value)) {
      throw new Error('Invalid n0ct.config.mjs theme.' + key + ': use a positive CSS length in px, rem, em, vh, vw, or %.');
    }
  }
  if (theme.glow !== undefined && !['subtle', 'balanced', 'strong'].includes(theme.glow)) {
    throw new Error('Invalid n0ct.config.mjs theme.glow: use subtle, balanced, or strong.');
  }

  const glow = theme.glow ?? 'balanced';
  const glowStrength = glow === 'subtle' ? '12%' : glow === 'strong' ? '34%' : '22%';
  const backgroundGlow = glow === 'subtle' ? '4%' : glow === 'strong' ? '11%' : '7%';
  const accentGlow = glow === 'subtle' ? '2%' : glow === 'strong' ? '7%' : '5%';
  const layout = [
    '--n0ct-glow-strength: ' + glowStrength + ';',
    '--n0ct-glow-background-strength: ' + backgroundGlow + ';',
    '--n0ct-glow-accent-strength: ' + accentGlow + ';',
    ...(theme.contentWidth ? ['--sl-content-width: ' + theme.contentWidth + ';'] : []),
    ...(theme.sidebarWidth ? ['--sl-sidebar-width: ' + theme.sidebarWidth + ';'] : []),
  ];
  return generateN0ctThemeSetCss(theme) + '\n:root { ' + layout.join(' ') + ' }\n';
}



export function createN0ctanePlugin(config: N0ctConfig): StarlightPlugin {
  return {
    name: 'starlight-n0ct',
    hooks: {
      async 'config:setup'({ astroConfig, addIntegration, addRouteMiddleware, updateConfig, config: starlightConfig, logger }) {
        const projectRoot = fileURLToPath(astroConfig.root);
        const runtimeDir = join(projectRoot, '.astro', 'n0ctane');
        const pwaConfig = config.integrations?.pwa;
        const pwaEnabled = pwaConfig !== undefined && pwaConfig !== false;
        const pwaOptions = pwaEnabled && typeof pwaConfig === 'object' ? pwaConfig : {};
        const notificationSetup = pwaEnabled ? createN0ctPwaNotificationsSetup(config) : undefined;
        if (notificationSetup && pwaOptions.serviceWorker === false) {
          throw new Error('N0ctane PWA notifications require a service worker. Remove integrations.pwa.serviceWorker = false or disable integrations.pwa.notifications.');
        }
        const baseValue = astroConfig.base || '/';
        const basePath = baseValue.endsWith('/') ? baseValue : baseValue + '/';
        const pwaAssetUrl = (path: string) => basePath + path.replace(/^\/+/, '');
        await mkdir(runtimeDir, { recursive: true });

        const themeSet = resolveN0ctThemeConfig(config.theme);
        const blogConfig = config.integrations?.blog;
        const blogEnabled = blogConfig !== false;
        const blogOptions = blogConfig && typeof blogConfig === 'object' ? blogConfig : {};
        const blogTitle = typeof blogOptions.title === 'string'
          ? (blogOptions.title.trim() || 'Blog')
          : blogOptions.title && typeof blogOptions.title === 'object'
            ? blogOptions.title
            : 'Blog';
        const blogPrefix = typeof blogOptions.prefix === 'string'
          ? blogOptions.prefix.split('/').filter(Boolean).join('/')
          : 'blog';
        const runtimeSettings = {
          favicon: config.favicon ?? '/favicon.svg',
          shareButton: config.shareButton !== false,
          footer: config.footer ?? {},
          sidebar: {
            topicDisplay: config.sidebar?.topicDisplay ?? 'collapsible',
            autoCollapse: config.sidebar?.autoCollapse === true,
          },
          versioning: config.versioning ?? false,
          search: normalizeN0ctSearchConfig(config.search, { tagsEnabled: Boolean(config.integrations?.tags) }),
          integrations: {
            tags: config.integrations?.tags
              ? { show: config.integrations.tags.show !== false }
              : false,
            kbd: config.integrations?.kbd !== false,
            blog: blogEnabled ? { title: blogTitle, prefix: blogPrefix } : false,
          },
          pwa: pwaEnabled ? {
            installButton: pwaOptions.installButton !== false,
            notifications: notificationSetup?.runtime ?? false,
          } : false,
          theme: {
            defaultTheme: themeSet.defaultTheme,
            themes: Object.entries(themeSet.themes).map(([id, theme]) => ({
              id,
              label: theme.label,
              favicon: theme.favicon,
              logo: theme.logo,
              colors: theme.colors,
            })),
          },
        };
        const settingsLiteral = JSON.stringify(runtimeSettings).replace(/</g, '\\u003c');

        const middlewarePath = join(runtimeDir, 'route-middleware.mjs');
        const tokenPath = join(runtimeDir, 'tokens.css');
        const middleware = `const settings = ${settingsLiteral};\nexport function onRequest(context, next) {\n  context.locals.n0ctane = settings;\n  return next();\n}\n`;
        await Promise.all([
          writeFile(middlewarePath, middleware, 'utf8'),
          writeFile(tokenPath, tokenStyles(config), 'utf8'),
        ]);

        addRouteMiddleware({ entrypoint: middlewarePath, order: 'pre' });

        // Register filename normalization on the configured processor: native
        // Sätteri mdast hooks by default, or Remark for an explicit Unified setup.
        addIntegration(createRemarkCodeFilenamesIntegration());

        if (pwaEnabled) {
          const manifestPath = pwaAssetUrl(pwaOptions.manifest ?? 'manifest.webmanifest');
          const appleTouchIcon = typeof pwaOptions.appleTouchIcon === 'string'
            ? pwaAssetUrl(pwaOptions.appleTouchIcon)
            : undefined;
          const themeColor = pwaOptions.themeColor ?? '#0B0D17';
          updateConfig({
            head: [
              ...(starlightConfig.head ?? []),
              { tag: 'link', attrs: { rel: 'manifest', href: manifestPath } },
              { tag: 'meta', attrs: { name: 'theme-color', content: themeColor } },
              { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
              ...(appleTouchIcon ? [{ tag: 'link' as const, attrs: { rel: 'apple-touch-icon', href: appleTouchIcon } }] : []),
            ],
          });
        }

        // Page sharing is independent from PWA support. PWA-enabled share links
        // include the install-query parameter; ordinary sites share the clean URL.
        addIntegration(createN0ctPwaIntegration({
          serviceWorkerUrl: pwaEnabled && pwaOptions.serviceWorker !== false
            ? pwaAssetUrl(pwaOptions.serviceWorker ?? 'sw.js')
            : undefined,
          scope: basePath,
          shareButton: config.shareButton !== false,
          installButton: pwaEnabled && pwaOptions.installButton !== false,
          installQueryParameter: pwaEnabled,
          manifestFile: pwaEnabled ? pwaOptions.manifest ?? 'manifest.webmanifest' : undefined,
          manifestUrl: pwaEnabled ? pwaAssetUrl(pwaOptions.manifest ?? 'manifest.webmanifest') : undefined,
          manifestIconUrl: pwaEnabled ? pwaAssetUrl(config.favicon ?? '/favicon.svg') : undefined,
          site: astroConfig.site,
          notificationManifest: notificationSetup?.manifest,
        }));
        // Tailwind v4 is installed as an Astro integration so consumers do not
        // have to repeat the Vite plugin setup in their own astro.config.mjs.
        addIntegration({
          name: 'starlight-n0ct-tailwind',
          hooks: {
            'astro:config:setup': ({ updateConfig }) => {
              updateConfig({ vite: { plugins: [tailwindcss()] } });
            },
          },
        });

        const existingCss = [...(starlightConfig.customCss ?? [])];
        const themeCssPath = fileURLToPath(new URL('./styles/theme.css', import.meta.url));
        const themeCssIndex = existingCss.indexOf(themeCssPath);
        // Keep generated tokens after the base theme stylesheet but before user CSS, so
        // project-level customCss can intentionally override theme tokens.
        const insertAt = themeCssIndex >= 0 ? themeCssIndex + 1 : existingCss.length;
        existingCss.splice(insertAt, 0, tokenPath);
        updateConfig({ customCss: existingCss });

        const hasAstroIcon = astroConfig.integrations.some((integration) => integration.name === 'astro-icon');
        if (!hasAstroIcon) {
          addIntegration(icon({
            iconDir: config.icons?.iconDir ?? './src/icons',
            include: { lucide: ['*'], ...(config.icons?.include ?? {}) },
          }));
        }

        for (const [themeId, theme] of Object.entries(themeSet.themes)) {
          for (const warning of validateN0ctThemeColors(theme.colors)) {
            logger.warn('Theme "' + themeId + '": ' + warning);
          }
        }
        logger.info('N0ctane named palettes, snapshot components, and runtime settings are ready.');
      },
    },
  };
}
