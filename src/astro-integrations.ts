import type { AstroIntegration } from 'astro';
import { unified } from '@astrojs/markdown-remark';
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

        if (markdown.processor) {
          throw new Error(
            'Starlight-N0ct KaTeX needs Astro’s Unified Markdown processor. Remove the custom markdown.processor setting or merge remark-math and rehype-katex into that processor manually.',
          );
        }

        const processor = unified({
          remarkPlugins: [...(markdown.remarkPlugins ?? []), remarkMath] as never,
          rehypePlugins: [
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
 * Keep these before Starlight in astro.config.mjs so Mermaid can register
 * its Markdown transform before Starlight finalizes the content pipeline.
 */
export function createN0ctAstroIntegrations(config: N0ctConfig): AstroIntegration[] {
  const configured = config.integrations ?? {};
  const integrations: AstroIntegration[] = [];

  // astro-mermaid must register before other Markdown-processing integrations.
  if (configured.mermaid !== undefined && configured.mermaid !== false) {
    const options = configured.mermaid && typeof configured.mermaid === 'object'
      ? configured.mermaid
      : {};
    integrations.push(mermaid(options as Parameters<typeof mermaid>[0]));
  }

  if (configured.katex !== undefined && configured.katex !== false) {
    const options = configured.katex && typeof configured.katex === 'object'
      ? configured.katex
      : {};
    integrations.push(katexIntegration(options));
  }

  return integrations;
}

export type N0ctAstroIntegrationOptions = N0ctPluginOptions;
