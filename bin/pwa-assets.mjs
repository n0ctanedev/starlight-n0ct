import { copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function writeIfMissing(path, content) {
  if (existsSync(path)) return false;
  await writeFile(path, content, 'utf8');
  return true;
}

/**
 * Add the PWA's static public files without replacing files an author already
 * customized. The generated manifest is relative-path safe for Astro base URLs.
 */
export async function scaffoldPwaAssets(directory, { name = 'Documentation', description = '' } = {}) {
  const publicDirectory = join(directory, 'public');
  await mkdir(publicDirectory, { recursive: true });

  const appName = String(name || 'Documentation').trim() || 'Documentation';
  const shortName = appName.length <= 12
    ? appName
    : appName.split(/\s+/).slice(0, 2).join(' ').slice(0, 12);
  const appDescription = String(description || 'Documentation you can install and read offline.');

  const manifest = {
    id: './',
    name: appName,
    short_name: shortName,
    description: appDescription,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#0B0D17',
    theme_color: '#0B0D17',
    icons: [
      { src: './pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: './pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: './pwa-badge-72.png', sizes: '72x72', type: 'image/png', purpose: 'monochrome' },
    ],
  };

  const worker = `const CACHE_NAME = 'n0ctane-pwa-v1';
const APP_ROOT = new URL('./', self.registration.scope).href;
const OFFLINE_URL = new URL('offline.html', self.registration.scope).href;
const STATIC_DESTINATIONS = new Set(['script', 'style', 'image', 'font', 'worker']);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(OFFLINE_URL);
    try {
      const response = await fetch(APP_ROOT, { cache: 'reload' });
      if (response.ok) await cache.put(APP_ROOT, response);
    } catch {
      // The offline page is sufficient to finish installation without a network.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('n0ctane-pwa-') && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match(OFFLINE_URL));
      }
    })());
    return;
  }

  if (!STATIC_DESTINATIONS.has(request.destination)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return Response.error();
    }
  })());
});
`;

  const offline = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0B0D17">
  <title>Offline · ${escapeHtml(appName)}</title>
  <style>
    :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #0b0d17; color: #e6eaf8; }
    body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 1.5rem; box-sizing: border-box; }
    main { width: min(100%, 34rem); padding: 2rem; border: 1px solid #343956; border-radius: 1.2rem; background: #131626; }
    .mark { display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: .8rem; background: linear-gradient(135deg,#8c42ff,#2acfff); color: #080a15; font-weight: 900; }
    h1 { margin: 1.25rem 0 .5rem; font-size: clamp(1.6rem, 5vw, 2.2rem); }
    p { color: #aeb7d4; line-height: 1.7; }
    a { display: inline-block; margin-top: .75rem; color: #2acfff; }
  </style>
</head>
<body>
  <main>
    <div class="mark" aria-hidden="true">N</div>
    <h1>You are offline</h1>
    <p>${escapeHtml(appName)} could not load this page because there is no network connection. Reconnect and try again. Pages you have already opened may still be available.</p>
    <a href="./">Return to the home page</a>
  </main>
</body>
</html>
`;

  const files = [
    ['manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n'],
    ['sw.js', worker],
    ['offline.html', offline],
  ];
  const created = [];
  const preserved = [];
  const updated = [];

  for (const [filename, content] of files) {
    const path = join(publicDirectory, filename);
    if (await writeIfMissing(path, content)) created.push(filename);
    else preserved.push(filename);
  }


  const notificationWorkerPath = join(publicDirectory, 'n0ctane-notifications-sw.js');
  if (!existsSync(notificationWorkerPath)) {
    await copyFile(join(packageRoot, 'assets', 'n0ctane-notifications-sw.js'), notificationWorkerPath);
    created.push('n0ctane-notifications-sw.js');
  } else {
    preserved.push('n0ctane-notifications-sw.js');
  }

  const serviceWorkerPath = join(publicDirectory, 'sw.js');
  const serviceWorkerSource = await readFile(serviceWorkerPath, 'utf8');
  if (!serviceWorkerSource.includes("importScripts('./n0ctane-notifications-sw.js')")) {
    await writeFile(
      serviceWorkerPath,
      serviceWorkerSource.trimEnd() + "\n\n// N0ctane PWA notifications share this service worker.\nimportScripts('./n0ctane-notifications-sw.js');\n",
      'utf8',
    );
    updated.push('sw.js');
  }

  for (const [filename, packageFilename] of [
    ['pwa-192.png', 'pwa-192.png'],
    ['pwa-512.png', 'pwa-512.png'],
    ['pwa-badge-72.png', 'pwa-badge-72.png'],
  ]) {
    const path = join(publicDirectory, filename);
    if (existsSync(path)) {
      preserved.push(filename);
      continue;
    }
    await copyFile(join(packageRoot, 'assets', packageFilename), path);
    created.push(filename);
  }

  return { created, preserved, updated };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}
