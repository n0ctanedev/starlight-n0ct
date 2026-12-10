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
      'astro:config:setup': ({ astroConfig, updateConfig }) => {
        const markdown = astroConfig.markdown as typeof astroConfig.markdown & {
          remarkPlugins?: unknown[];
          rehypePlugins?: unknown[];
        };
        const existingProcessor = markdown.processor;

        if (existingProcessor && !isUnifiedProcessor(existingProcessor)) {
          throw new Error(
            'Starlight-N0ct KaTeX requires Astro’s Unified Markdown processor. Replace the Sätteri or custom processor with unified() from @astrojs/markdown-remark, or disable integrations.katex.',
          );
        }

        const existingOptions = existingProcessor?.options ?? {};
        const processor = unified({
          ...existingOptions,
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
 * Astro-side integrations used alongside starlight(n0ctane(config)).
 * KaTeX sets up Unified first; astro-mermaid then detects that processor and
 * adds its Mermaid transforms to the same pipeline. Keep both before Starlight.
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

  return integrations;
}

export type N0ctAstroIntegrationOptions = N0ctPluginOptions;
