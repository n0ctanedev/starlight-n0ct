import { describe, expect, it, vi } from 'vitest';
import imageZoom from 'starlight-image-zoom';
import { createN0ctBlogImageZoomComposer, createN0ctIntegrations, resolveAnnouncementOptionsWithBasePath } from './integrations.js';

describe('Starlight announcement base paths', () => {
  it('prefixes internal root-relative announcement links with Astro base', () => {
    const options = resolveAnnouncementOptionsWithBasePath({
      displayMode: 'stack',
      announcements: [
        {
          id: 'release',
          content: 'A release is available.',
          link: { text: 'Read more', href: '/integrations/pwa/' },
        },
      ],
    }, '/starlight-n0ct/');

    expect(options).toMatchObject({
      displayMode: 'stack',
      announcements: [{
        id: 'release',
        link: {
          text: 'Read more',
          href: '/starlight-n0ct/integrations/pwa/',
        },
      }],
    });
  });

  it('does not duplicate an existing base path or rewrite external links', () => {
    const options = resolveAnnouncementOptionsWithBasePath({
      announcements: [
        { id: 'prefixed', content: 'Already prefixed.', link: { href: '/starlight-n0ct/changelog/' } },
        { id: 'external', content: 'External link.', link: { href: 'https://example.com/releases' } },
        { id: 'fragment', content: 'Page section.', link: { href: '#features' } },
      ],
    }, '/starlight-n0ct/');

    expect(options).toMatchObject({
      announcements: [
        { id: 'prefixed', link: { href: '/starlight-n0ct/changelog/' } },
        { id: 'external', link: { href: 'https://example.com/releases' } },
        { id: 'fragment', link: { href: '#features' } },
      ],
    });
  });

  it('leaves links unchanged when the site is hosted at the domain root', () => {
    const options = resolveAnnouncementOptionsWithBasePath({
      announcements: [{ id: 'root', content: 'Root site.', link: { href: '/docs/' } }],
    }, '/');

    expect(options).toMatchObject({
      announcements: [{ id: 'root', link: { href: '/docs/' } }],
    });
  });
});


describe('core image zoom', () => {
  it('is always registered last, even when the legacy optional key is false', () => {
    const plugins = createN0ctIntegrations({ imageZoom: false, quiz: false });
    expect(plugins.at(-1)?.name).toBe(imageZoom().name);
  });
});


describe('Blog and Image Zoom MarkdownContent composition', () => {
  it('preserves existing Starlight components while installing the composed MarkdownContent override', async () => {
    const updateConfig = vi.fn();
    const plugin = createN0ctBlogImageZoomComposer('/theme/BlogImageZoomMarkdownContent.astro');
    const setup = plugin.hooks?.['config:setup'];

    expect(setup).toBeTypeOf('function');
    await setup?.({
      config: {
        components: {
          Sidebar: '/theme/Sidebar.astro',
          ThemeSelect: '/theme/ThemeSelect.astro',
        },
      },
      updateConfig,
    } as never);

    expect(updateConfig).toHaveBeenCalledWith({
      components: {
        Sidebar: '/theme/Sidebar.astro',
        ThemeSelect: '/theme/ThemeSelect.astro',
        MarkdownContent: '/theme/BlogImageZoomMarkdownContent.astro',
      },
    });
  });
});
