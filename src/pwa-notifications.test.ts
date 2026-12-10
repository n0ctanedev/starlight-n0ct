import { describe, expect, it } from 'vitest';
import type { N0ctConfig } from './types.js';
import { createN0ctPwaNotificationsSetup } from './pwa-notifications.js';

describe('PWA notification configuration', () => {
  it('uses the configured Blog prefix and independently named channels', () => {
    const config: N0ctConfig = {
      title: 'Example docs',
      integrations: {
        blog: { prefix: 'journal/releases' },
        announcement: {
          announcements: [
            {
              id: 'release-1',
              content: 'A <strong>new release</strong> is available.',
              link: { text: 'Read more', href: '/changelog/' },
            },
          ],
        },
        pwa: {
          notifications: {
            pollIntervalHours: 3,
            pollIntervalsMinutes: [30, 60, 180, 360, 720, 1440],
            blog: { sender: 'News' },
            announcements: { sender: 'Product updates' },
          },
        },
      },
    };

    const setup = createN0ctPwaNotificationsSetup(config);

    expect(setup?.manifest.pollIntervalHours).toBe(3);
    expect(setup?.manifest.pollIntervalMinutes).toBe(180);
    expect(setup?.manifest.pollIntervalsMinutes).toEqual([30, 60, 180, 360, 720, 1440]);
    expect(setup?.runtime.pollIntervalsMinutes).toEqual([30, 60, 180, 360, 720, 1440]);
    expect(setup?.manifest.blog).toEqual({
      enabled: true,
      sender: 'News',
      feedUrl: 'journal/releases/rss.xml',
    });
    expect(setup?.manifest.announcements).toEqual({
      enabled: true,
      sender: 'Product updates',
      items: [{
        id: 'release-1',
        content: 'A <strong>new release</strong> is available.',
        href: '/changelog/',
      }],
    });
    expect(setup?.runtime.blog.enabled).toBe(true);
    expect(setup?.runtime.announcements.enabled).toBe(true);
  });

  it('supports a custom RSS URL and clamps the configured default interval', () => {
    const config: N0ctConfig = {
      title: 'Example docs',
      integrations: {
        blog: false,
        pwa: {
          notifications: {
            pollIntervalHours: 90,
            blog: { feedUrl: '/feed/custom.xml' },
          },
        },
      },
    };

    const setup = createN0ctPwaNotificationsSetup(config);
    expect(setup?.manifest.pollIntervalHours).toBe(24);
    expect(setup?.manifest.pollIntervalMinutes).toBe(1440);
    expect(setup?.manifest.pollIntervalsMinutes).toEqual([30, 60, 360, 720, 1440]);
    expect(setup?.manifest.blog.feedUrl).toBe('feed/custom.xml');
    expect(setup?.manifest.blog.sender).toBe('News');
    expect(setup?.manifest.announcements.enabled).toBe(false);
  });

  it('locks the visitor cadence when the developer provides an empty interval list', () => {
    const setup = createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: {
        blog: {},
        pwa: {
          notifications: {
            pollIntervalHours: 1,
            pollIntervalsMinutes: [],
            blog: {},
          },
        },
      },
    });

    expect(setup?.manifest.pollIntervalMinutes).toBe(60);
    expect(setup?.manifest.pollIntervalsMinutes).toEqual([]);
    expect(setup?.runtime.pollIntervalsMinutes).toEqual([]);
  });

  it('sanitizes invalid or duplicate developer interval choices', () => {
    const setup = createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: {
        blog: {},
        pwa: {
          notifications: {
            pollIntervalsMinutes: [360, 30, 360, 0, -1, 1441, 60.5],
            blog: {},
          },
        },
      },
    });

    expect(setup?.manifest.pollIntervalsMinutes).toEqual([30, 360]);
  });

  it('does not create notification assets when no channel is enabled or announcements are absent', () => {
    expect(createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: { pwa: { notifications: { blog: false, announcements: false } } },
    })).toBeUndefined();

    expect(createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: { pwa: { notifications: { announcements: true } } },
    })).toBeUndefined();
  });

  it('respects developer opt-outs and the top-level notification switch', () => {
    expect(createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: {
        blog: {},
        announcement: { announcements: [{ id: 'one', content: 'Hello' }] },
        pwa: { notifications: { enabled: false, blog: {}, announcements: {} } },
      },
    })).toBeUndefined();

    const setup = createN0ctPwaNotificationsSetup({
      title: 'Example docs',
      integrations: {
        blog: { rss: false },
        announcement: { announcements: [{ id: 'one', content: 'Hello' }] },
        pwa: { notifications: { blog: {}, announcements: {} } },
      },
    });
    expect(setup?.manifest.blog.enabled).toBe(false);
    expect(setup?.manifest.announcements.enabled).toBe(true);
  });
});
