import type { AstroIntegration } from 'astro';
import { isUnifiedProcessor, unified } from '@astrojs/markdown-remark';
import mermaid from 'astro-mermaid';
import 'katex/contrib/mhchem';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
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

        if (
          existingProcessor &&
          !isUnifiedProcessor(existingProcessor) &&
          existingProcessor.name !== 'satteri'
        ) {
          throw new Error(
            'Starlight-N0ct KaTeX requires Astro’s Unified Markdown processor. A custom Markdown processor is configured; merge remark-math and rehype-katex into it manually or disable integrations.katex.',
          );
        }

        // Astro 7 defaults to Sätteri. KaTeX uses remark/rehype plugins, so
        // intentionally switch the default processor to Unified when enabled.
        // Existing Unified processor options are preserved; Sätteri-specific
        // plugins cannot be carried across and should be migrated manually.
        const existingOptions = (isUnifiedProcessor(existingProcessor)
          ? existingProcessor.options
          : {}) as {
            remarkPlugins?: unknown[];
            rehypePlugins?: unknown[];
            [key: string]: unknown;
          };
        const mdxNodeTypes = [
          'mdxFlowExpression',
          'mdxJsxFlowElement',
          'mdxJsxTextElement',
          'mdxTextExpression',
          'mdxjsEsm',
        ];
        const existingRemarkRehype = existingOptions.remarkRehype ?? {};
        const processor = unified({
          ...existingOptions,
          remarkRehype: {
            ...existingRemarkRehype,
            // Preserve MDX ESM/JSX nodes through remark-rehype so rehype-raw
            // can handle raw HTML without attempting to compile MDX nodes.
            passThrough: [
              ...((existingRemarkRehype as { passThrough?: string[] }).passThrough ?? []),
              ...mdxNodeTypes,
            ],
          } as never,
          remarkPlugins: [
            ...(existingOptions.remarkPlugins ?? []),
            ...(markdown.remarkPlugins ?? []),
            remarkMath,
          ] as never,
          rehypePlugins: [
            ...(existingOptions.rehypePlugins ?? []),
            ...(markdown.rehypePlugins ?? []),
            [rehypeKatex, options],
          ] as never,
        });

        updateConfig({ markdown: { processor } });
      },
    },
  };
}

/**
 * Run related Astro config hooks as one integration. Astro's config hook
 * argument is a snapshot of the user's config, so forwarding the config
 * returned by updateConfig is important: astro-mermaid must see the Unified
 * processor created by KaTeX and add its transforms to that same processor.
 */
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
 * KaTeX configures Unified first; astro-mermaid then extends that processor.
 * The composed integration must remain before Starlight in astro.config.mjs.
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

  return integrations.length ? [composeAstroIntegrations(integrations)] : [];
}

export type N0ctAstroIntegrationOptions = N0ctPluginOptions;
