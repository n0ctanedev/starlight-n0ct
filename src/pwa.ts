import type { AstroIntegration } from 'astro';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { N0ctPwaNotificationsManifest } from './pwa-notifications.js';

export interface N0ctPwaIntegrationOptions {
  /** Base-path-aware URL of the public service worker. Omit to disable registration. */
  serviceWorkerUrl?: string;
  /** Scope granted to the service worker. */
  scope?: string;
  /** Show the navbar share action. */
  shareButton?: boolean;
  /** Add the install-query parameter to shared links and handle install requests on arrival. */
  installQueryParameter?: boolean;
  /** Base-path-aware favicon URL used by the app manifest. */
  manifestIconUrl?: string;
  /** Show a header action that opens the browser's native install confirmation when available. Defaults to true. */
  installButton?: boolean;
  /** Public manifest filename, relative to the build output directory. */
  manifestFile?: string;
  /** Base-path-aware URL to the public manifest. */
  manifestUrl?: string;
  /** Canonical site origin from Astro config, used to resolve the manifest and app ID. */
  site?: string;
  /** Static RSS and hardcoded announcement sources consumed by the service worker. */
  notificationManifest?: N0ctPwaNotificationsManifest;
}

/** Query key appended to shared PWA links to request the install experience. */
export const N0CT_INSTALL_QUERY_PARAMETER = 'n0ct-install';

/** Build the share target while preserving the page's existing query and fragment. */
export function buildN0ctShareUrl(pageUrl: string, pwaEnabled: boolean): string {
  const url = new URL(pageUrl);
  if (pwaEnabled) {
    url.searchParams.set(N0CT_INSTALL_QUERY_PARAMETER, '1');
  } else {
    url.searchParams.delete(N0CT_INSTALL_QUERY_PARAMETER);
  }
  return url.href;
}

/**
 * Register the generated service worker, expose page sharing, and handle
 * browser-managed installation where the platform supports it.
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
        if (options.shareButton !== false) {
          scripts.push(`
const n0ctBuildShareUrl = (pageUrl) => {
  const url = new URL(pageUrl);
  if (${options.installQueryParameter === true}) {
    url.searchParams.set('n0ct-install', '1');
  } else {
    url.searchParams.delete('n0ct-install');
  }
  return url.href;
};
const n0ctSharePageData = () => ({
  title: document.title,
  text: document.querySelector('meta[name="description"]')?.getAttribute('content') || document.title,
  url: n0ctBuildShareUrl(window.location.href),
});
const n0ctCopyShareUrl = async (url) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return;
    } catch {
      // Fall through to the older copy mechanism if clipboard permission is denied.
    }
  }
  const field = document.createElement('textarea');
  field.value = url;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Clipboard access is unavailable.');
};
const n0ctShowShareToast = (button, message) => {
  const status = button.querySelector('[data-n0ct-share-status]');
  if (!status) return;
  status.textContent = message;
  status.classList.add('is-visible');
  if (button.__n0ctShareToastTimer) window.clearTimeout(button.__n0ctShareToastTimer);
  button.__n0ctShareToastTimer = window.setTimeout(() => {
    status.classList.remove('is-visible');
  }, 2600);
};
if (!window.__n0ctPwaShareListener) {
  window.__n0ctPwaShareListener = true;
  document.addEventListener('click', async (event) => {
    const button = event.target instanceof Element
      ? event.target.closest('[data-n0ct-pwa-share]')
      : null;
    if (!button || button.hasAttribute('disabled')) return;
    event.preventDefault();
    const shareData = n0ctSharePageData();
    button.setAttribute('disabled', '');
    try {
      // canShare() validates the exact payload before opening the native share UI.
      const canUseNativeShare = typeof navigator.share === 'function' &&
        (typeof navigator.canShare !== 'function' || navigator.canShare(shareData));
      if (canUseNativeShare) {
        await navigator.share(shareData);
      } else {
        await n0ctCopyShareUrl(shareData.url);
        n0ctShowShareToast(button, 'Link copied to clipboard');
      }
    } catch (error) {
      // AbortError means the visitor dismissed the native share sheet; do not copy.
      if (error?.name === 'AbortError') return;
      console.warn('[N0ctane] Native sharing failed; trying to copy the page link.', error);
      try {
        await n0ctCopyShareUrl(shareData.url);
        n0ctShowShareToast(button, 'Link copied to clipboard');
      } catch (copyError) {
        console.warn('[N0ctane] Could not share or copy the page link.', copyError);
        n0ctShowShareToast(button, 'Could not copy link');
      }
    } finally {
      button.removeAttribute('disabled');
    }
  });
}
`);
        }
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
  const clearN0ctAppBadge = () => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      navigator.standalone === true;
    if (!isStandalone) return;

    if (typeof navigator.clearAppBadge === 'function') {
      void navigator.clearAppBadge().catch(() => {});
    }
    // Clear the worker's persistent unread counter as well as the platform badge.
    // The worker may not be ready yet during the first page execution, so wait
    // for the active registration instead of relying only on navigator.clearAppBadge().
    void navigator.serviceWorker.ready.then((registration) => {
      registration.active?.postMessage({ type: 'N0CT_CLEAR_APP_BADGE' });
    }).catch(() => {});
  };
  // Opening the installed app marks its accumulated notifications as seen.
  clearN0ctAppBadge();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') clearN0ctAppBadge();
  });
}`);
        }

        if (options.installButton !== false || options.installQueryParameter === true) {
          scripts.push(`
let n0ctDeferredInstallPrompt;
let n0ctAppInstalled = false;
let n0ctInstallCheckComplete = false;
let n0ctInstallQueryPending = ${options.installQueryParameter === true
  ? "new URLSearchParams(window.location.search).get('n0ct-install') === '1'"
  : 'false'};
const n0ctInstallQueryDialog = () => document.querySelector('[data-n0ct-pwa-install-query-dialog]');
const n0ctCloseInstallQueryDialog = () => {
  const dialog = n0ctInstallQueryDialog();
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
  n0ctInstallQueryPending = false;
};
const n0ctOpenInstallQueryDialog = () => {
  if (!n0ctInstallQueryPending || n0ctAppInstalled || !n0ctInstallCheckComplete) return;
  const dialog = n0ctInstallQueryDialog();
  if (!dialog) return;

  // The dialog is rendered beside the header social icons. Mobile header layouts
  // can hide that ancestor while showModal() still makes the document inert.
  // Move it to the document body first so the modal and backdrop remain visible.
  if (dialog.parentElement !== document.body) {
    document.body.append(dialog);
  }

  n0ctInstallQueryPending = false;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
};
if (n0ctInstallQueryPending) {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('n0ct-install');
  window.history.replaceState(window.history.state, '', cleanUrl.href);
}
const n0ctIsStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const n0ctHasNativeInstall = () => typeof navigator.install === 'function';
const n0ctManifestUrl = document.querySelector('link[rel="manifest"]')?.href;
const syncN0ctInstallButtons = () => {
  const canInstall = n0ctInstallCheckComplete && !n0ctAppInstalled && !n0ctIsStandalone() &&
    (n0ctHasNativeInstall() || Boolean(n0ctDeferredInstallPrompt));
  document.querySelectorAll('[data-n0ct-pwa-install]').forEach((button) => {
    button.hidden = !canInstall;
  });
  document.querySelectorAll('[data-n0ct-pwa-install-help]').forEach((message) => {
    message.hidden = canInstall;
  });
};
const checkN0ctInstalled = async () => {
  if (n0ctIsStandalone()) {
    n0ctAppInstalled = true;
  } else if (typeof navigator.getInstalledRelatedApps === 'function' && n0ctManifestUrl) {
    try {
      const installedApps = await navigator.getInstalledRelatedApps();
      const currentManifestUrl = new URL(n0ctManifestUrl, document.baseURI).href;
      n0ctAppInstalled = installedApps.some((app) =>
        app.platform === 'webapp' &&
        app.url &&
        new URL(app.url, document.baseURI).href === currentManifestUrl
      );
    } catch (error) {
      console.warn('[N0ctane] Could not check installed app state.', error);
    }
  }
  if (n0ctAppInstalled) n0ctDeferredInstallPrompt = undefined;
  n0ctInstallCheckComplete = true;
  syncN0ctInstallButtons();
  if (n0ctAppInstalled) n0ctCloseInstallQueryDialog();
  else n0ctOpenInstallQueryDialog();
};
window.addEventListener('beforeinstallprompt', (event) => {
  // Prefer the newer Web Install API when the browser provides it.
  if (n0ctHasNativeInstall()) return;
  event.preventDefault();
  n0ctDeferredInstallPrompt = event;
  syncN0ctInstallButtons();
});
document.addEventListener('astro:page-load', () => {
  syncN0ctInstallButtons();
  void checkN0ctInstalled();
});
if (!window.__n0ctPwaInstallListener) {
  window.__n0ctPwaInstallListener = true;
  document.addEventListener('click', async (event) => {
    const dismiss = event.target instanceof Element
      ? event.target.closest('[data-n0ct-pwa-install-dismiss]')
      : null;
    if (dismiss) {
      event.preventDefault();
      n0ctCloseInstallQueryDialog();
      return;
    }
    const target = event.target instanceof Element
      ? event.target.closest('[data-n0ct-pwa-install]')
      : null;
    if (!target || target.hasAttribute('disabled')) return;
    if (target instanceof HTMLAnchorElement) event.preventDefault();

    const useNativeInstall = n0ctHasNativeInstall();
    const installPrompt = n0ctDeferredInstallPrompt;
    if (!useNativeInstall && !installPrompt) return;

    if (!useNativeInstall) n0ctDeferredInstallPrompt = undefined;
    target.setAttribute('disabled', '');
    try {
      if (useNativeInstall) {
        // Browser-managed install UI must be invoked from this user gesture.
        await navigator.install();
        n0ctAppInstalled = true;
      } else {
        // Fallback for Chromium versions without navigator.install().
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice?.outcome === 'accepted') n0ctAppInstalled = true;
      }
      if (target.hasAttribute('data-n0ct-pwa-install-query-action')) {
        n0ctCloseInstallQueryDialog();
      }
    } catch (error) {
      console.warn('[N0ctane] Could not open the browser install prompt.', error);
    } finally {
      target.removeAttribute('disabled');
      syncN0ctInstallButtons();
    }
  });
}
window.addEventListener('pageshow', () => { void checkN0ctInstalled(); });
window.addEventListener('appinstalled', () => {
  n0ctAppInstalled = true;
  n0ctDeferredInstallPrompt = undefined;
  syncN0ctInstallButtons();
  n0ctCloseInstallQueryDialog();
});
syncN0ctInstallButtons();
void checkN0ctInstalled();
`);
        }
        if (scripts.length) injectScript('page', scripts.join('\n'));
      },
      'astro:build:done': async ({ dir }) => {
        const outputDirectory = fileURLToPath(dir);

        if (options.manifestFile && (options.manifestIconUrl || (options.site && options.manifestUrl))) {
          const manifestPath = join(outputDirectory, options.manifestFile.replace(/^[/\\]+/, ''));
          const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as Record<string, any>;
          let manifestChanged = false;

          if (options.manifestIconUrl) {
            const iconUrl = new URL(options.manifestIconUrl, 'https://n0ct.invalid');
            const scopePath = new URL(options.scope ?? '/', 'https://n0ct.invalid')
              .pathname.replace(/\/+$/, '');
            const iconPathname = decodeURIComponent(iconUrl.pathname);
            const outputIconPathname = scopePath &&
              (iconPathname === scopePath || iconPathname.startsWith(`${scopePath}/`))
              ? iconPathname.slice(scopePath.length)
              : iconPathname;
            const iconOutputPath = join(
              outputDirectory,
              outputIconPathname.replace(/^\/+/, ''),
            );
            const iconDirectory = dirname(iconOutputPath);
            const iconUrlDirectory = iconUrl.pathname.slice(0, iconUrl.pathname.lastIndexOf('/')) || '';
            let sharp: typeof import('sharp').default;
            try {
              sharp = createRequire(import.meta.resolve('astro'))('sharp') as typeof import('sharp').default;
            } catch {
              throw new Error(
                'PWA icon fallback generation requires the optional "sharp" package. Install sharp in your site project, then rebuild so N0ctane can rasterize your configured favicon into the 192x192 and 512x512 Chromium install icons.',
              );
            }
            const faviconBytes = await readFile(iconOutputPath);
            const generatedIconEntries = [];
            for (const size of [192, 512]) {
              const filename = `n0ctane-pwa-${size}.png`;
              const outputPath = join(iconDirectory, filename);
              const png = await sharp(faviconBytes, { density: Math.max(size, 192) })
                .resize(size, size, { fit: 'contain' })
                .png()
                .toBuffer();
              await writeFile(outputPath, png);
              generatedIconEntries.push({
                src: `${iconUrlDirectory}/${filename}`,
                sizes: `${size}x${size}`,
                type: 'image/png',
                purpose: 'any',
              });
            }
            const iconExtension = iconUrl.pathname.toLowerCase().split('.').pop();
            const iconMimeType = ({
              svg: 'image/svg+xml',
              png: 'image/png',
              jpg: 'image/jpeg',
              jpeg: 'image/jpeg',
              webp: 'image/webp',
              ico: 'image/x-icon',
            } as Record<string, string>)[iconExtension ?? ''] ?? 'application/octet-stream';
            manifest.icons = [
              {
                src: options.manifestIconUrl,
                sizes: 'any',
                type: iconMimeType,
                purpose: 'any',
              },
              ...generatedIconEntries,
            ];
            manifestChanged = true;
          }

          if (options.site && options.manifestUrl) {
            const manifestUrl = new URL(options.manifestUrl, options.site).href;
            const manifestId = new URL(
              typeof manifest.id === 'string'
                ? manifest.id
                : typeof manifest.start_url === 'string'
                  ? manifest.start_url
                  : './',
              manifestUrl,
            ).href;
            const relatedApplications = Array.isArray(manifest.related_applications)
              ? manifest.related_applications
              : [];
            const alreadyDeclared = relatedApplications.some((app: Record<string, unknown>) => {
              if (app.platform !== 'webapp') return false;
              try {
                return (typeof app.url === 'string' && new URL(app.url, manifestUrl).href === manifestUrl) ||
                  (typeof app.id === 'string' && new URL(app.id, manifestUrl).href === manifestId);
              } catch {
                return false;
              }
            });

            if (!alreadyDeclared) {
              manifest.related_applications = [
                ...relatedApplications,
                { platform: 'webapp', url: manifestUrl, id: manifestId },
              ];
              manifestChanged = true;
            }
          }

          if (manifestChanged) {
            await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
          }
        }

        if (options.manifestFile && options.manifestFile !== 'manifest.webmanifest') {
          const notificationWorkerPath = join(outputDirectory, 'n0ctane-notifications-sw.js');
          try {
            const worker = await readFile(notificationWorkerPath, 'utf8');
            const manifestReference = "new URL('manifest.webmanifest', N0CT_PUSH_APP_ROOT)";
            const updatedWorker = worker.replace(
              manifestReference,
              `new URL(${JSON.stringify(options.manifestFile)}, N0CT_PUSH_APP_ROOT)`,
            );
            if (updatedWorker !== worker) {
              await writeFile(notificationWorkerPath, updatedWorker, 'utf8');
            }
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
          }
        }

        if (options.notificationManifest) {
          await writeFile(
            join(outputDirectory, 'n0ct-notifications.json'),
            JSON.stringify(options.notificationManifest, null, 2) + '\n',
            'utf8',
          );
        }
      },
    },
  };
}
