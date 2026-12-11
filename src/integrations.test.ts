import { describe, expect, it } from 'vitest';
import { resolveAnnouncementOptionsWithBasePath } from './integrations.js';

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
