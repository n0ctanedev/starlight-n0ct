import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { buildN0ctShareUrl, createN0ctPwaIntegration } from './pwa.js';


function runInjectedPwaScript(
  script: string,
  { href = 'https://example.com/docs/page/', share, canShare, install }:
    { href?: string; share?: (data: ShareData) => Promise<void>; canShare?: (data: ShareData) => boolean; install?: () => Promise<void> } = {},
) {
  const listeners = new Map<string, Array<(event: any) => unknown>>();
  const shareStatus = {
    textContent: '',
    classList: { add: vi.fn(), remove: vi.fn() },
  };
  const installButton = {
    hidden: true,
    hasAttribute: (name: string) => name === 'data-n0ct-pwa-install-query-action',
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
  };
  const installHelp = { hidden: true };
  const button = {
    hasAttribute: () => false,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    querySelector: (selector: string) => selector === '[data-n0ct-share-status]' ? shareStatus : null,
  };
  const body = {
    append: vi.fn((element: any) => { element.parentElement = body; }),
  };
  const dialog = {
    parentElement: { hidden: true },
    open: false,
    showModal: vi.fn(function (this: { open: boolean }) { this.open = true; }),
    close: vi.fn(function (this: { open: boolean }) { this.open = false; }),
    setAttribute: vi.fn(function (this: { open: boolean }) { this.open = true; }),
    removeAttribute: vi.fn(function (this: { open: boolean }) { this.open = false; }),
  };
  const location = new URL(href);
  const clipboardWrite = vi.fn(async (_text: string) => {});
  const navigatorMock: Record<string, any> = {
    clipboard: { writeText: clipboardWrite },
    ...(share ? { share } : {}),
    ...(canShare ? { canShare } : {}),
    ...(install ? { install } : {}),
  };
  const windowMock: Record<string, any> = {
    location,
    history: {
      state: null,
      replaceState: vi.fn((_state: unknown, _title: string, nextUrl: string) => {
        windowMock.location = new URL(nextUrl);
      }),
    },
    matchMedia: () => ({ matches: false }),
    addEventListener: vi.fn(),
    setTimeout: vi.fn(() => 1),
    clearTimeout: vi.fn(),
  };
  const documentMock: Record<string, any> = {
    title: 'Example page',
    body,
    addEventListener: (name: string, listener: (event: any) => unknown) => {
      const registered = listeners.get(name) ?? [];
      registered.push(listener);
      listeners.set(name, registered);
    },
    querySelector: (selector: string) => {
      if (selector === 'meta[name="description"]') return { getAttribute: () => 'Page description' };
      if (selector === '[data-n0ct-pwa-install-query-dialog]') return dialog;
      return null;
    },
    querySelectorAll: (selector: string) => selector === '[data-n0ct-pwa-install]'
      ? [installButton]
      : selector === '[data-n0ct-pwa-install-help]' ? [installHelp] : [],
    createElement: () => ({
      style: {},
      setAttribute: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
    }),
    execCommand: () => true,
  };
  class MockElement {
    constructor(private readonly kind: 'share' | 'install' | 'dismiss') {}
    closest(selector: string) {
      if (selector === '[data-n0ct-pwa-share]' && this.kind === 'share') return button;
      if (selector === '[data-n0ct-pwa-install]' && this.kind === 'install') return installButton;
      if (selector === '[data-n0ct-pwa-install-dismiss]' && this.kind === 'dismiss') return {};
      return null;
    }
  }
  class MockAnchorElement {}
  runInNewContext(script, {
    window: windowMock,
    document: documentMock,
    navigator: navigatorMock,
    URL,
    URLSearchParams,
    Element: MockElement,
    HTMLAnchorElement: MockAnchorElement,
    console: { warn: vi.fn() },
  });
  return {
    listeners,
    window: windowMock,
    navigator: navigatorMock,
    clipboardWrite,
    shareStatus,
    dialog,
    body,
    installButton,
    clickShare: async () => {
      for (const listener of listeners.get('click') ?? []) {
        await listener({ target: new MockElement('share'), preventDefault: vi.fn() });
      }
    },
    clickInstall: async () => {
      for (const listener of listeners.get('click') ?? []) {
        await listener({ target: new MockElement('install'), preventDefault: vi.fn() });
      }
    },
  };
}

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
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('navigator.canShare(shareData)'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('navigator.share(shareData)'));
    expect(injectScript).toHaveBeenCalledWith('page', expect.stringContaining('n0ctCopyShareUrl'));
    const script = injectScript.mock.calls[0]?.[1] as string;
    expect(script).toContain("url.searchParams.set('n0ct-install', '1')");
    expect(script).toContain('Link copied to clipboard');
    expect(script).toContain("status.classList.add('is-visible')");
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
    expect(script).toContain("typeof navigator.clearAppBadge === 'function'");
    expect(script).toContain("postMessage({ type: 'N0CT_CLEAR_APP_BADGE' })");
    expect(script).toContain("document.addEventListener('visibilitychange'");
    expect(script).toContain("typeof navigator.install === 'function'");
expect(script).toContain("typeof navigator.getInstalledRelatedApps === 'function'");
expect(script).toContain("app.platform === 'webapp'");
expect(script).toContain('n0ctManifestUrl');
expect(script).toContain('n0ctInstallCheckComplete');
    expect(script).toContain("querySelectorAll('[data-n0ct-pwa-install]')");
    expect(script).toContain("document.addEventListener('click', async (event) =>");
    expect(script).toContain('target instanceof HTMLAnchorElement');
    expect(script).toContain('if (!useNativeInstall && !installPrompt)');

expect(script).toContain('void checkN0ctInstalled()');
    expect(script).toContain("addEventListener('beforeinstallprompt'");
    expect(script).toContain('event.preventDefault()');
    expect(script).toContain('await navigator.install()');
    expect(script).toContain('await installPrompt.prompt()');
    expect(script).toContain("addEventListener('astro:page-load'");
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


  it('executes PWA share fallback with the install query and visible confirmation', async () => {
    const injectScript = vi.fn();
    createN0ctPwaIntegration({
      shareButton: true,
      installButton: false,
      installQueryParameter: true,
    }).hooks['astro:config:setup']?.({ command: 'build', injectScript } as never);
    const script = injectScript.mock.calls[0]?.[1] as string;
    const browser = runInjectedPwaScript(script, {
      href: 'https://example.com/docs/page/?lang=en#section',
    });

    await browser.clickShare();

    expect(browser.clipboardWrite).toHaveBeenCalledWith(
      'https://example.com/docs/page/?lang=en&n0ct-install=1#section',
    );
    expect(browser.shareStatus.textContent).toBe('Link copied to clipboard');
    expect(browser.shareStatus.classList.add).toHaveBeenCalledWith('is-visible');
  });

  it('opens the install panel from the shared query and waits for a user action', async () => {
    const injectScript = vi.fn();
    const install = vi.fn(async () => {});
    createN0ctPwaIntegration({
      serviceWorkerUrl: undefined,
      shareButton: false,
      installButton: false,
      installQueryParameter: true,
    }).hooks['astro:config:setup']?.({ command: 'build', injectScript } as never);
    const script = injectScript.mock.calls[0]?.[1] as string;
    const browser = runInjectedPwaScript(script, {
      href: 'https://example.com/docs/page/?n0ct-install=1&lang=en#section',
      install,
    });

    expect(browser.dialog.showModal).toHaveBeenCalledOnce();
    expect(browser.body.append).toHaveBeenCalledWith(browser.dialog);
    expect(browser.dialog.parentElement).toBe(browser.body);
    expect(browser.window.location.search).toBe('?lang=en');
    expect(install).not.toHaveBeenCalled();

    await browser.clickInstall();

    expect(install).toHaveBeenCalledOnce();
    expect(browser.dialog.close).toHaveBeenCalledOnce();
  });

  it('keeps native sharing on clean URLs when PWA support is disabled', async () => {
    const injectScript = vi.fn();
    const share = vi.fn(async (_data: ShareData) => {});
    const canShare = vi.fn(() => true);
    createN0ctPwaIntegration({
      serviceWorkerUrl: undefined,
      shareButton: true,
      installButton: false,
      installQueryParameter: false,
    }).hooks['astro:config:setup']?.({ command: 'build', injectScript } as never);
    const script = injectScript.mock.calls[0]?.[1] as string;
    const browser = runInjectedPwaScript(script, {
      href: 'https://example.com/docs/page/?lang=en&n0ct-install=1#section',
      share,
      canShare,
    });

    await browser.clickShare();

    expect(canShare).toHaveBeenCalledOnce();
    expect(share).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.com/docs/page/?lang=en#section',
    }));
    expect(browser.clipboardWrite).not.toHaveBeenCalled();
  });

  it('renders the share action independently from PWA support and allows it to be hidden', async () => {
    const component = await readFile(new URL('./components/PwaSocialIcons.astro', import.meta.url), 'utf8');
    expect(component).toContain('const showShareButton = runtime.shareButton !== false');
    expect(component).toContain('{showShareButton && (');
    expect(component).toContain('data-n0ct-pwa-share');
    expect(component).toContain('data-n0ct-share-status');
    expect(component).toContain('<DefaultSocialIcons />');
    expect(component).toContain('data-n0ct-pwa-install-query-dialog');
    expect(component).toContain('data-n0ct-pwa-install-query-action');
  });

  it('builds clean non-PWA share links and install-request PWA share links', () => {
    const page = 'https://example.com/docs/page/?lang=en#section';
    expect(buildN0ctShareUrl(page, false)).toBe(page);
    expect(buildN0ctShareUrl(page, true)).toBe(
      'https://example.com/docs/page/?lang=en&n0ct-install=1#section',
    );
    expect(buildN0ctShareUrl('https://example.com/?n0ct-install=1&x=2', false)).toBe(
      'https://example.com/?x=2',
    );
  });

  it('opens the query-triggered install panel and keeps the real browser prompt user-activated', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      shareButton: true,
      installButton: false,
      installQueryParameter: true,
    });
    const setup = integration.hooks['astro:config:setup'];
    setup?.({ command: 'build', injectScript } as never);
    const script = injectScript.mock.calls[0]?.[1] as string;
    expect(script).toContain("get('n0ct-install') === '1'");
    expect(script).toContain("dialog.showModal()");
    expect(script).toContain('data-n0ct-pwa-install-query-dialog');
    expect(script).toContain('await navigator.install()');
    expect(script).toContain('await installPrompt.prompt()');
    expect(script).toContain('n0ctInstallQueryPending');
  });

  it('reuses the configured SVG favicon for notification icon and badge surfaces', async () => {
    const worker = await readFile(new URL('../assets/n0ctane-notifications-sw.js', import.meta.url), 'utf8');
    const demoWorker = await readFile(new URL('../docs/public/n0ctane-notifications-sw.js', import.meta.url), 'utf8');
    expect(demoWorker).toBe(worker);
    expect(worker).toContain("new URL('manifest.webmanifest', N0CT_PUSH_APP_ROOT)");
    expect(worker).toContain("icon: iconUrl, badge: iconUrl");
    expect(worker).toContain("new URL('favicon.svg', N0CT_PUSH_APP_ROOT)");
    expect(worker).not.toContain('n0ctane-pwa-192.png');
    expect(worker).not.toContain('pwa-badge-72.png');
    expect(worker).toContain('self.navigator?.setAppBadge');
    expect(worker).toContain('self.navigator.clearAppBadge');
    expect(worker).toContain("indexedDB.open(N0CT_BADGE_DB_NAME, 1)");
    expect(worker).toContain("N0CT_CLEAR_APP_BADGE");
    expect(worker).toContain('requireInteraction: true');
    expect(worker).toContain('silent: false');
    expect(worker).toContain("addEventListener('notificationclose'");
    expect(worker).toContain("getNotifications({ tag: event.notification.tag })");
    expect(worker).toContain('addN0ctUnreadNotification(tag)');
    expect(worker).toContain('removeN0ctUnreadNotification(event.notification.tag)');
  });

  it('explains notification presentation limits in the permission panel', async () => {
    const component = await readFile(new URL('./components/PwaNotifications.astro', import.meta.url), 'utf8');
    expect(component).toContain('Notification.requestPermission()');
    expect(component).toContain('Pop-up alerts are requested where supported');
    expect(component).toContain('app icon badge tracks unread notifications');
    expect(component).toContain('enable banners and app icon badges in your device notification settings');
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

  it('writes the configured SVG favicon into the production manifest', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-icon-'));
    try {
      await writeFile(join(directory, 'manifest.webmanifest'), JSON.stringify({ icons: [] }), 'utf8');
      await mkdir(join(directory, 'favicons'), { recursive: true });
      await writeFile(join(directory, 'favicons/brand.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#123456"/></svg>', 'utf8');
      const integration = createN0ctPwaIntegration({
        manifestFile: 'manifest.webmanifest',
        scope: '/docs/',
        manifestIconUrl: '/docs/favicons/brand.svg',
      });
      const buildDone = integration.hooks['astro:build:done'];
      await buildDone?.({ dir: pathToFileURL(directory + '/') } as never);
      const written = JSON.parse(await readFile(join(directory, 'manifest.webmanifest'), 'utf8'));
      expect(written.icons).toEqual([
        {
          src: '/docs/favicons/brand.svg',
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any',
        },
        {
          src: '/docs/favicons/n0ctane-pwa-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/docs/favicons/n0ctane-pwa-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
      ]);
      expect((await readFile(join(directory, 'favicons/n0ctane-pwa-192.png'))).length).toBeGreaterThan(0);
      expect((await readFile(join(directory, 'favicons/n0ctane-pwa-512.png'))).length).toBeGreaterThan(0);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('updates the notification worker when a custom manifest filename is configured', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-custom-manifest-'));
    try {
      await writeFile(join(directory, 'custom.webmanifest'), JSON.stringify({ icons: [] }), 'utf8');
      await writeFile(join(directory, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#123456"/></svg>', 'utf8');
      await writeFile(
        join(directory, 'n0ctane-notifications-sw.js'),
        "const N0CT_PUSH_MANIFEST_URL = new URL('manifest.webmanifest', N0CT_PUSH_APP_ROOT);",
        'utf8',
      );
      const integration = createN0ctPwaIntegration({
        manifestFile: 'custom.webmanifest',
        manifestUrl: '/custom.webmanifest',
        manifestIconUrl: '/favicon.svg',
      });
      await integration.hooks['astro:build:done']?.({ dir: pathToFileURL(directory + '/') } as never);
      const worker = await readFile(join(directory, 'n0ctane-notifications-sw.js'), 'utf8');
      expect(worker).toContain("new URL(\"custom.webmanifest\", N0CT_PUSH_APP_ROOT)");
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

  it('supports page sharing without a service worker or install button', () => {
    const injectScript = vi.fn();
    const integration = createN0ctPwaIntegration({
      serviceWorkerUrl: undefined,
      installButton: false,
    });
    const setup = integration.hooks['astro:config:setup'];

    setup?.({ command: 'build', injectScript } as never);

    expect(injectScript).toHaveBeenCalledOnce();
    const script = injectScript.mock.calls[0]?.[1] as string;
    expect(script).toContain('navigator.canShare(shareData)');
    expect(script).toContain('navigator.share(shareData)');
    expect(script).toContain('n0ctCopyShareUrl');
    expect(script).not.toContain('beforeinstallprompt');
    expect(script).not.toContain('register("/sw.js"');
  });
});
