import { describe, expect, it } from 'vitest';
import type { N0ctConfig } from './types.js';
import { createN0ctPwaNotificationsSetup } from './pwa-notifications.js';

describe('PWA Web Push configuration', () => {
  it('compiles Blog and announcement channels with a public Worker endpoint', () => {
    const config: N0ctConfig = {
      title: 'Example docs',
      integrations: {
        blog: { prefix: 'journal/releases' },
        announcement: {
          announcements: [{
            id: 'release-1',
            content: 'A <strong>new release</strong> is available.',
            link: { text: 'Read more', href: '/changelog/' },
          }],
        },
        pwa: {
          notifications: {
            push: { endpoint: 'https://updates.example.workers.dev/' },
            blog: { sender: 'News' },
            announcements: { sender: 'Product updates' },
          },
        },
      },
    };
    const setup = createN0ctPwaNotificationsSetup(config);
    expect(setup?.manifest.version).toBe(2);
    expect(setup?.manifest.blog).toEqual({ enabled: true, sender: 'News', feedUrl: 'journal/releases/rss.xml' });
    expect(setup?.manifest.announcements.items).toEqual([{
      id: 'release-1',
      content: 'A <strong>new release</strong> is available.',
      href: '/changelog/',
    }]);
    expect(setup?.runtime.push.endpoint).toBe('https://updates.example.workers.dev');
  });

  it('supports a custom RSS URL and keeps the push backend optional during setup', () => {
    const setup = createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: { blog: false, pwa: { notifications: { blog: { feedUrl: '/feed/custom.xml' } } } },
    });
    expect(setup?.manifest.blog.feedUrl).toBe('feed/custom.xml');
    expect(setup?.manifest.announcements.enabled).toBe(false);
    expect(setup?.runtime.push.endpoint).toBeUndefined();
  });

  it('rejects insecure remote Worker endpoints', () => {
    const setup = createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: { blog: {}, pwa: { notifications: { push: { endpoint: 'http://updates.example.test' }, blog: {} } } },
    });
    expect(setup?.runtime.push.endpoint).toBeUndefined();
  });

  it('does not create notification metadata when every channel is disabled', () => {
    expect(createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: { pwa: { notifications: { blog: false, announcements: false } } },
    })).toBeUndefined();
  });
});
