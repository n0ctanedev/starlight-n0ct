import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createN0ctPwaIntegration } from './pwa.js';

describe('N0ctane PWA integration', () => {
  it('injects base-path-aware worker registration and install handling in production builds', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      serviceWorkerUrl: '/docs/sw.js',
      scope: '/docs/',
      installButton: true,
    });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'build', injectScript } as never);

    expect(injectScript).toHaveBeenCalledOnce();
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('register("/docs/sw.js"'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('scope: "/docs/"'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('beforeinstallprompt'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining("addEventListener('astro:page-load', syncN0ctInstallButtons)"));
  });

  it('does not register a worker or install listener in development', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({ serviceWorkerUrl: '/sw.js' });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'dev', injectScript } as never);

    expect(injectScript).not.toHaveBeenCalled();
  });


  it('writes the configured notification manifest into the production output', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-notifications-'));
    try {
      const manifest = {
        version: 1 as const,
        pollIntervalHours: 6,
        pollIntervalMinutes: 360,
        pollIntervalsMinutes: [30, 60, 360, 720, 1440],
        blog: { enabled: true, sender: 'News', feedUrl: 'blog/rss.xml' },
        announcements: { enabled: false, sender: 'Updates', items: [] },
      };
      const integration = createN0ctPwaIntegration({ notificationManifest: manifest });
      const buildDone = integration.hooks['astro:build:done'];

      await buildDone?.({ dir: pathToFileURL(directory + '/') } as never);

      const written = JSON.parse(await readFile(join(directory, 'n0ct-notifications.json'), 'utf8'));
      expect(written).toEqual(manifest);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('supports manifest-only installations without a service worker or custom install button', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      serviceWorkerUrl: undefined,
      installButton: false,
    });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'build', injectScript } as never);

    expect(injectScript).not.toHaveBeenCalled();
  });
});
