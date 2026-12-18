import announcement from 'starlight-announcement';
import blog from 'starlight-blog';
import imageZoom from 'starlight-image-zoom';
import kbd from 'starlight-kbd';
import llmActions from 'starlight-llm-actions';
import llmsTxt from 'starlight-llms-txt';
import linksValidator from 'starlight-links-validator';
import scrollToTop from 'starlight-scroll-to-top';
import sidebarSwipe from 'starlight-sidebar-swipe';
import starlightQuiz from 'starlight-quiz';
import { starlightBasePath } from 'starlight-base-path';
import starlightVersions from 'starlight-versions';
import type { StarlightPlugin } from '@astrojs/starlight/types';
import { resolveBasePathHref } from './components/docs/resolve-base-path.js';
import type { N0ctConfig, N0ctPluginOptions } from './types.js';

// These packages export Starlight plugin factories. They are registered in the
// Starlight `plugins` list, not the Astro `integrations` list.
type PluginFactory = (options?: Record<string, unknown>) => StarlightPlugin;

type StarlightIntegrationName = Exclude<keyof NonNullable<N0ctConfig['integrations']>, 'tags' | 'codeblocks' | 'katex' | 'mermaid' | 'pwa' | 'imageZoom' | 'astroGallery'>;

const factories: Record<StarlightIntegrationName, PluginFactory> = {
  basePath: starlightBasePath as PluginFactory,
  announcement: announcement as PluginFactory,
  kbd: kbd as PluginFactory,
  llmsTxt: llmsTxt as PluginFactory,
  scrollToTop: scrollToTop as PluginFactory,
  llmActions: llmActions as PluginFactory,
  sidebarSwipe: sidebarSwipe as PluginFactory,
  linksValidator: linksValidator as PluginFactory,
  blog: blog as PluginFactory,
  quiz: starlightQuiz as PluginFactory,
};

/**
 * Compose Starlight Blog's MarkdownContent override with the Image Zoom runtime.
 *
 * Blog installs its own MarkdownContent override. The upstream Image Zoom plugin
 * deliberately does not replace an existing override, so its auto-wrapping works
 * but the required <starlight-image-zoom> runtime is never rendered. This plugin
 * runs after both upstream plugins and points MarkdownContent at our wrapper.
 */
export function createN0ctBlogImageZoomComposer(componentPath: string): StarlightPlugin {
  return {
    name: 'starlight-n0ct-blog-image-zoom-composer',
    hooks: {
      'config:setup': ({ config, updateConfig }) => {
        const existingOverride = config.components?.MarkdownContent;
        console.info('[n0ctane-image-zoom] Composing MarkdownContent', {
          existingOverride: existingOverride ?? 'default',
          targetOverride: componentPath,
        });
        updateConfig({
          components: {
            ...(config.components ?? {}),
            MarkdownContent: componentPath,
          },
        });
      },
    },
  };
}

/**
 * Starlight Announcement renders its configured link href directly instead of
 * passing it through Astro's base URL handling. Prefix only internal,
 * root-relative announcement links so GitHub Pages subpath deployments work.
 *
 * The PWA notification manifest deliberately keeps the original configured
 * hrefs; the Cloudflare Worker resolves those against the site's full URL.
 */
export function resolveAnnouncementOptionsWithBasePath(
  options: Record<string, unknown>,
  baseUrl: string,
): Record<string, unknown> {
  if (!Array.isArray(options.announcements)) return options;

  return {
    ...options,
    announcements: options.announcements.map((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value;

      const item = value as Record<string, unknown>;
      const link = item.link;
      if (!link || typeof link !== 'object' || Array.isArray(link)) return value;

      const linkOptions = link as Record<string, unknown>;
      if (typeof linkOptions.href !== 'string') return value;

      const href = resolveBasePathHref(linkOptions.href, baseUrl);
      return href === linkOptions.href
        ? value
        : { ...item, link: { ...linkOptions, href } };
    }),
  };
}

/** Wrap the upstream plugin so its banner links receive Astro's configured base. */
function basePathAwareAnnouncement(options: Record<string, unknown>): StarlightPlugin {
  const plugin = announcement(options);
  return {
    ...plugin,
    hooks: {
      ...plugin.hooks,
      'config:setup': (context) => {
        const basePathOptions = resolveAnnouncementOptionsWithBasePath(
          options,
          context.astroConfig.base,
        );
        const basePathPlugin = announcement(basePathOptions);
        return basePathPlugin.hooks?.['config:setup']?.(context);
      },
    },
  };
}

const defaultKeyboardTypes = [
  { id: 'mac', label: 'macOS', detector: 'apple' },
  { id: 'windows', label: 'Windows', detector: 'windows' },
  { id: 'linux', label: 'Linux', detector: 'linux', default: true },
];

/** Build each bundled Starlight integration from the short N0ct config. */
export function createN0ctIntegrations(config: N0ctConfig['integrations'] = {}): StarlightPlugin[] {
  const dedicatedLlmsTxtEnabled = config.llmsTxt !== false;
  const llmActionsOptions = config.llmActions;
  if (dedicatedLlmsTxtEnabled && llmActionsOptions && llmActionsOptions.llmsTxt === true) {
    throw new Error(
      'N0ctane: both integrations.llmsTxt and integrations.llmActions.llmsTxt are enabled. Keep the dedicated llmsTxt integration (default), or set integrations.llmsTxt = false to let llmActions generate llms.txt.',
    );
  }

  const plugins = (Object.entries(factories) as Array<[keyof typeof factories, PluginFactory]>)
    .flatMap(([name, factory]) => {
      const configured = config[name] as N0ctPluginOptions | undefined;
      if (configured === false) return [];
      // Quiz is opt-in for projects that predate this feature.
      if (name === 'quiz' && configured === undefined) return [];
      const options = { ...(configured ?? {}) };

      // N0ctane owns ThemeSelect and conditionally renders KbdPicker itself.
      // Disable the plugin's automatic ThemeSelect replacement to avoid a conflict.
      if (name === 'kbd') options.globalPicker = false;

      // starlight-kbd requires at least one keyboard type and exactly one
      // default. Supply cross-platform presets when the user has not provided
      // their own set; explicit `types` always take precedence.
      if (name === 'kbd' && options.types === undefined) {
        options.types = defaultKeyboardTypes.map((type) => ({ ...type }));
      }

      // Prefer the dedicated llmsTxt integration when enabled. If it is disabled,
      // allow llmActions to own that feature unless the user explicitly opts out.
      if (name === 'llmActions' && options.llmsTxt === undefined) {
        options.llmsTxt = !dedicatedLlmsTxtEnabled;
      }

      return [name === 'announcement' ? basePathAwareAnnouncement(options) : factory(options)];
    });

  // Image zoom is core and runs last so its MarkdownContent override stays active.
  return [...plugins, imageZoom()];
}

/** Register the upstream Starlight Versions plugin when its config is enabled.
 * The plugin owns archiving, routing, version-aware sidebars and the selector UI.
 */
export function createN0ctVersioning(config: N0ctConfig['versioning']): StarlightPlugin[] {
  if (!config) return [];
  return [starlightVersions(config)];
}
