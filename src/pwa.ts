import type { AstroIntegration } from 'astro';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { N0ctPwaNotificationsManifest } from './pwa-notifications.js';

export interface N0ctPwaIntegrationOptions {
  /** Base-path-aware URL of the public service worker. Omit to disable registration. */
  serviceWorkerUrl?: string;
  /** Scope granted to the service worker. */
  scope?: string;
  /** Intercept the browser install promotion and expose it through the header button. Disabled by default. */
  installButton?: boolean;
  /** Static RSS and hardcoded announcement sources consumed by the service worker. */
  notificationManifest?: N0ctPwaNotificationsManifest;
}

/**
 * Register the generated service worker. Leave Chromium's native install
 * promotion untouched unless the legacy N0ctane header button is explicitly enabled.
 */
export function createN0ctPwaIntegration(options: N0ctPwaIntegrationOptions = {}): AstroIntegration {
  return {
    name: 'starlight-n0ct-pwa',
    hooks: {
      'astro:config:setup': ({ command, injectScript }) => {
        // The script is compiled into the production output. Never register a
        // worker while running the development server.
        if (command !== 'build') return;

        const scripts: string[] = [];
        if (options.serviceWorkerUrl) {
          scripts.push(`
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(${JSON.stringify(options.serviceWorkerUrl)}, {
      scope: ${JSON.stringify(options.scope ?? '/')}
    }).catch((error) => {
      console.warn('[N0ctane PWA] Service worker registration failed.', error);
    });
  }, { once: true });
}`);
        }

        if (options.installButton === true) {
          scripts.push(`
let n0ctDeferredInstallPrompt;
const syncN0ctInstallButtons = () => {
  document.querySelectorAll('[data-n0ct-pwa-install]').forEach((button) => {
    button.hidden = !n0ctDeferredInstallPrompt;
  });
};
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  n0ctDeferredInstallPrompt = event;
  syncN0ctInstallButtons();
});
document.addEventListener('astro:page-load', syncN0ctInstallButtons);
syncN0ctInstallButtons();
window.addEventListener('appinstalled', () => {
  n0ctDeferredInstallPrompt = undefined;
  document.querySelectorAll('[data-n0ct-pwa-install]').forEach((button) => {
    button.hidden = true;
  });
});
if (!window.__n0ctPwaInstallListener) {
  window.__n0ctPwaInstallListener = true;
  document.addEventListener('click', async (event) => {
    const target = event.target instanceof Element
      ? event.target.closest('[data-n0ct-pwa-install]')
      : null;
    if (!target || !n0ctDeferredInstallPrompt) return;

    const installPrompt = n0ctDeferredInstallPrompt;
    n0ctDeferredInstallPrompt = undefined;
    target.setAttribute('disabled', '');
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (error) {
      console.warn('[N0ctane PWA] Could not open the install prompt.', error);
    } finally {
      target.removeAttribute('disabled');
      target.hidden = true;
    }
  });
}`);
        }

        if (scripts.length) injectScript('page', scripts.join('\n'));
      },
      ...(options.notificationManifest ? {
        'astro:build:done': async ({ dir }) => {
          const outputDirectory = fileURLToPath(dir);
          await writeFile(
            join(outputDirectory, 'n0ct-notifications.json'),
            JSON.stringify(options.notificationManifest, null, 2) + '\n',
            'utf8',
          );
        },
      } : {}),
    },
  };
}
