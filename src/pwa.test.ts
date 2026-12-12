import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createN0ctPwaIntegration } from './pwa.js';

describe('N0ctane PWA integration', () => {
  it('injects the optional header install bridge when explicitly enabled', () => {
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
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('event.preventDefault()'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining("addEventListener('astro:page-load'"));
  });

  it('enables the browser-native install action by default', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      serviceWorkerUrl: '/docs/sw.js',
      scope: '/docs/',
    });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'build', injectScript } as never);

    expect(injectScript).toHaveBeenCalledOnce();
    const script = injectScript.mock.calls[0]?.[1] as string;
    expect(script).toContain('register("/docs/sw.js"');
    expect(script).toContain('scope: "/docs/"');
    expect(script).toContain("typeof navigator.install === 'function'");
expect(script).toContain("typeof navigator.getInstalledRelatedApps === 'function'");
expect(script).toContain("app.platform === 'webapp'");
expect(script).toContain('n0ctManifestUrl');
expect(script).toContain('n0ctInstallCheckComplete');
    expect(script).toContain("querySelectorAll('[data-n0ct-pwa-install-fallback]')");
    expect(script).toContain('button.hidden = canInstall');
    expect(script).toContain("window.addEventListener('click', async (event) =>");
    expect(script).toContain('event.stopImmediatePropagation()');
    expect(script).toContain('}, true);');
    expect(script).toContain('if (!useNativeInstall && !installPrompt)');

expect(script).toContain('void checkN0ctInstalled()');
    expect(script).toContain("addEventListener('beforeinstallprompt'");
    expect(script).toContain('event.preventDefault()');
    expect(script).toContain('await navigator.install()');
    expect(script).toContain('await installPrompt.prompt()');
    expect(script).toContain("addEventListener('astro:page-load'");
  });

  it('keeps hero install actions hidden until the browser confirms installability', async () => {
    const hero = await readFile(new URL('./components/Hero.astro', import.meta.url), 'utf8');

    expect(hero).toContain('runtime.pwa?.installButton === true && currentPath === basePath');
    expect(hero).toContain('const showHeroActions = actions.length > 0 || showHomeInstallAction;');
    expect(hero).toContain(':global(.hero .actions [data-n0ct-pwa-install][hidden])');
    expect(hero).toContain(':global(.hero .actions [data-n0ct-pwa-install-fallback][hidden])');
    expect(hero).toContain(':global(.hero .actions:has(> [data-n0ct-pwa-install]:only-child[hidden]))');
    expect(hero.match(/display: none !important;/g)).toHaveLength(2);
  });

  it('can disable the in-page install action explicitly', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      serviceWorkerUrl: '/docs/sw.js',
      installButton: false,
    });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'build', injectScript } as never);

    expect(injectScript).toHaveBeenCalledOnce();
    const script = injectScript.mock.calls[0]?.[1] as string;
    expect(script).toContain('register("/docs/sw.js"');
    expect(script).not.toContain('beforeinstallprompt');
    expect(script).not.toContain('data-n0ct-pwa-install');
  });

  it('does not register a worker or install listener in development', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({ serviceWorkerUrl: '/sw.js' });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'dev', injectScript } as never);

    expect(injectScript).not.toHaveBeenCalled();
  });


  it('adds a self-related app entry to the built manifest for installed-state detection', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-manifest-'));
    try {
      const manifest = {
        id: '/docs/',
        start_url: './',
        scope: './',
        name: 'Docs',
        related_applications: [],
      };
      await writeFile(join(directory, 'manifest.webmanifest'), JSON.stringify(manifest), 'utf8');

      const integration = createN0ctPwaIntegration({
        site: 'https://example.com',
        manifestFile: 'manifest.webmanifest',
        manifestUrl: '/docs/manifest.webmanifest',
      });
      const buildDone = integration.hooks['astro:build:done'];
      await buildDone?.({ dir: pathToFileURL(directory + '/') } as never);

      const written = JSON.parse(await readFile(join(directory, 'manifest.webmanifest'), 'utf8'));
      expect(written.related_applications).toContainEqual({
        platform: 'webapp',
        url: 'https://example.com/docs/manifest.webmanifest',
        id: 'https://example.com/docs/',
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('writes the configured notification manifest into the production output', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-notifications-'));
    try {
      const manifest = {
        version: 2 as const,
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
