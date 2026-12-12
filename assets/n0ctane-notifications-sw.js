/* N0ctane server-originated Web Push notifications.
 * Imported by the site's existing service worker; it does not register a second worker.
 */
const N0CT_PUSH_APP_ROOT = new URL('./', self.registration.scope);
const N0CT_PUSH_MANIFEST_URL = new URL('manifest.webmanifest', N0CT_PUSH_APP_ROOT);
let n0ctPushIconsPromise;

async function getN0ctPushIcons() {
  if (!n0ctPushIconsPromise) {
    n0ctPushIconsPromise = (async () => {
      try {
        const response = await fetch(N0CT_PUSH_MANIFEST_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('The app manifest could not be loaded.');
        const manifest = await response.json();
        const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
        const selectedIcon = icons.find((icon) => icon.type === 'image/svg+xml') || icons[0];
        if (selectedIcon && typeof selectedIcon.src === 'string') {
          const iconUrl = new URL(selectedIcon.src, N0CT_PUSH_MANIFEST_URL).href;
          // Reuse the exact configured app icon for both notification surfaces.
          return { icon: iconUrl, badge: iconUrl };
        }
      } catch (error) {
        console.warn('[N0ctane PWA] Could not resolve the notification icon from the app manifest.', error);
      }
      const fallback = new URL('favicon.svg', N0CT_PUSH_APP_ROOT).href;
      return { icon: fallback, badge: fallback };
    })();
  }
  return n0ctPushIconsPromise;
}

async function syncN0ctPushAppBadge(excludedTag) {
  if (typeof self.navigator?.setAppBadge !== 'function') return;
  try {
    const notifications = await self.registration.getNotifications();
    const unreadCount = notifications.filter((notification) =>
      !excludedTag || notification.tag !== excludedTag
    ).length;
    if (unreadCount > 0) {
      await self.navigator.setAppBadge(unreadCount);
    } else if (typeof self.navigator.clearAppBadge === 'function') {
      await self.navigator.clearAppBadge();
    }
  } catch (error) {
    // App icon badging is an enhancement; it must never block Web Push delivery.
    console.warn('[N0ctane PWA] Could not update the app icon badge.', error);
  }
}

function n0ctPushTarget(value) {
  try {
    const raw = String(value || '');
    const relative = raw.startsWith('/') ? raw.replace(/^\/+/, '') : raw;
    const target = new URL(relative || './', N0CT_PUSH_APP_ROOT);
    if (target.origin !== self.location.origin || !['https:', 'http:'].includes(target.protocol)) return N0CT_PUSH_APP_ROOT.href;
    return target.href;
  } catch {
    return N0CT_PUSH_APP_ROOT.href;
  }
}

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data?.text?.() || '' };
  }
  const title = typeof message.title === 'string' && message.title.trim() ? message.title.trim().slice(0, 80) : 'New updates';
  const body = typeof message.body === 'string' ? message.body.slice(0, 180) : '';
  const target = n0ctPushTarget(message.url);
  event.waitUntil((async () => {
    const icons = await getN0ctPushIcons();
    await self.registration.showNotification(title, {
      body,
      icon: icons.icon,
      badge: icons.badge,
      tag: typeof message.tag === 'string' && message.tag
        ? message.tag.slice(0, 120)
        : 'n0ctane-content-update-' + Date.now(),
      renotify: false,
      data: { url: target },
    });
    await syncN0ctPushAppBadge();
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = n0ctPushTarget(event.notification.data?.url);
  event.waitUntil((async () => {
    await syncN0ctPushAppBadge(event.notification.tag);
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === target && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  })());
});

self.addEventListener('notificationclose', (event) => {
  event.waitUntil(syncN0ctPushAppBadge(event.notification.tag));
});
