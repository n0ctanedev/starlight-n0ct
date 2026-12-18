import type { AstroIntegration } from 'astro';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSatteriProcessor, satteri } from '@astrojs/markdown-satteri';
import { isUnifiedProcessor, unified } from '@astrojs/markdown-remark';
import mermaid from 'astro-mermaid';
import 'katex/contrib/mhchem';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { satteriKatex, type SatteriKatexOptions } from 'satteri-katex';
import type { N0ctConfig, N0ctPluginOptions } from './types.js';

function katexIntegration(options: Record<string, unknown>): AstroIntegration {
  return {
    name: 'starlight-n0ct-katex',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        const markdown = config.markdown as typeof config.markdown & {
          remarkPlugins?: unknown[];
          rehypePlugins?: unknown[];
        };
        const existingProcessor = markdown.processor;

        // Astro 7 uses Sätteri by default. Keep it in place so MDX imports,
        // JSX components, and Astro's Rust-based pipeline remain native.
        // Sätteri parses math itself; satteri-katex renders those math nodes.
        if (!existingProcessor || isSatteriProcessor(existingProcessor)) {
          const existingOptions = isSatteriProcessor(existingProcessor)
            ? existingProcessor.options
            : { mdastPlugins: [], hastPlugins: [], features: {} };
          const processor = satteri({
            ...existingOptions,
            features: {
              ...existingOptions.features,
              math: true,
            },
            mdastPlugins: [
              ...(existingOptions.mdastPlugins ?? []),
              satteriKatex(options as SatteriKatexOptions),
            ],
          });
          updateConfig({ markdown: { processor } });
          return;
        }

        // Preserve projects that explicitly opted into Unified and its plugin
        // ecosystem. This path is only used when the project already selected
        // Unified; the default Astro 7 path above never switches processors.
        if (isUnifiedProcessor(existingProcessor)) {
          const existingOptions = existingProcessor.options;
          const processor = unified({
            ...existingOptions,
            remarkPlugins: [
              ...(existingOptions.remarkPlugins ?? []),
              ...(markdown.remarkPlugins ?? []),
              remarkMath,
            ],
            rehypePlugins: [
              ...(existingOptions.rehypePlugins ?? []),
              ...(markdown.rehypePlugins ?? []),
              [rehypeKatex, options],
            ],
          });
          updateConfig({ markdown: { processor } });
          return;
        }

        throw new Error(
          'Starlight-N0ct KaTeX supports Astro Sätteri and Unified processors. A custom Markdown processor is configured; add math parsing and KaTeX rendering to it manually or disable integrations.katex.',
        );
      },
    },
  };
}

/**
 * Run related Astro config hooks as one integration. Astro's config hook
 * argument is a snapshot of the user's config, so forwarding the config
 * returned by updateConfig is important: astro-mermaid must see the processor
 * created by KaTeX and add its transforms to that same processor.
 */
/** Resolve Astro Gallery from the consuming site's root rather than this package's location. */
async function loadAstroGallery(root: URL): Promise<(options: Record<string, unknown>) => AstroIntegration> {
  const projectRequire = createRequire(new URL('package.json', root));
  const packageJsonPath = projectRequire.resolve('astro-gallery/package.json');
  const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8')) as {
    exports?: Record<string, string | { import?: string; default?: string }>;
  };
  const rootExport = packageJson.exports?.['.'];
  const importTarget = typeof rootExport === 'string'
    ? rootExport
    : rootExport?.import ?? rootExport?.default;

  if (!importTarget) {
    throw new Error('The installed astro-gallery package does not expose an ESM entry point.');
  }

  const entryUrl = pathToFileURL(resolve(dirname(packageJsonPath), importTarget)).href;
  const { default: gallery } = await import(/* @vite-ignore */ entryUrl);
  return gallery;
}

function astroGalleryIntegration(options: Record<string, unknown>): AstroIntegration {
  return {
    name: 'starlight-n0ct-astro-gallery',
    hooks: {
      'astro:config:setup': async (context) => {
        // Resolve from the consuming site only when enabled. This also handles
        // local file:.. demo installs where the dependency sits in docs/node_modules.
        const gallery = await loadAstroGallery(context.config.root);
        const optionalIntegration = gallery(options);
        await optionalIntegration.hooks?.['astro:config:setup']?.(context);
      },
    },
  };
}

function composeAstroIntegrations(integrations: AstroIntegration[]): AstroIntegration {
  return {
    name: 'starlight-n0ct-astro-integrations',
    hooks: {
      'astro:config:setup': async (options) => {
        let currentConfig = options.config;
        const updateConfig = (newConfig: Parameters<typeof options.updateConfig>[0]) => {
          currentConfig = options.updateConfig(newConfig);
          return currentConfig;
        };

        for (const integration of integrations) {
          const setup = integration.hooks?.['astro:config:setup'];
          if (setup) {
            await setup({
              ...options,
              config: currentConfig,
              updateConfig,
            });
          }
        }
      },
    },
  };
}

/**
 * Astro-side integrations used alongside starlight(n0ctane(config)).
 * KaTeX extends the current Markdown processor first; astro-mermaid then
 * extends that same processor. Keep n0ctaneAstro before Starlight in Astro's
 * integrations array.
 */
export function createN0ctAstroIntegrations(config: N0ctConfig): AstroIntegration[] {
  const configured = config.integrations ?? {};
  const integrations: AstroIntegration[] = [];

  if (configured.katex !== undefined && configured.katex !== false) {
    const options = configured.katex && typeof configured.katex === 'object'
      ? configured.katex
      : {};
    integrations.push(katexIntegration(options));
  }

  if (configured.mermaid !== undefined && configured.mermaid !== false) {
    const options = configured.mermaid && typeof configured.mermaid === 'object'
      ? configured.mermaid
      : {};
    integrations.push(mermaid(options as Parameters<typeof mermaid>[0]));
  }

  if (configured.astroGallery !== undefined && configured.astroGallery !== false) {
    const options = configured.astroGallery && typeof configured.astroGallery === 'object'
      ? configured.astroGallery
      : {};
    integrations.push(astroGalleryIntegration(options));
  }

  return integrations.length ? [composeAstroIntegrations(integrations)] : [];
}

export type N0ctAstroIntegrationOptions = N0ctPluginOptions;
