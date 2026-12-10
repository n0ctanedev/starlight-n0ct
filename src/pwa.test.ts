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
