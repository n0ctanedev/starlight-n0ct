/* N0ctane server-originated Web Push notifications.
 * Imported by the site's existing service worker; it does not register a second worker.
 */
const N0CT_PUSH_APP_ROOT = new URL('./', self.registration.scope);
const N0CT_PUSH_MANIFEST_URL = new URL('manifest.webmanifest', N0CT_PUSH_APP_ROOT);
const N0CT_BADGE_DB_NAME = 'n0ctane-pwa-notifications';
const N0CT_BADGE_STORE = 'state';
const N0CT_BADGE_KEY = 'unread-tags';
let n0ctPushIconsPromise;
let n0ctBadgeDatabasePromise;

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

function openN0ctBadgeDatabase() {
  if (!n0ctBadgeDatabasePromise) {
    n0ctBadgeDatabasePromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in self)) {
        reject(new Error('IndexedDB is unavailable.'));
        return;
      }
      const request = indexedDB.open(N0CT_BADGE_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(N0CT_BADGE_STORE)) {
          database.createObjectStore(N0CT_BADGE_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open notification badge storage.'));
      request.onblocked = () => reject(new Error('Notification badge storage is blocked.'));
    }).catch((error) => {
      n0ctBadgeDatabasePromise = undefined;
      throw error;
    });
  }
  return n0ctBadgeDatabasePromise;
}

async function readN0ctUnreadTags() {
  const database = await openN0ctBadgeDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(N0CT_BADGE_STORE, 'readonly');
    const request = transaction.objectStore(N0CT_BADGE_STORE).get(N0CT_BADGE_KEY);
    request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
    request.onerror = () => reject(request.error || new Error('Could not read unread notification state.'));
  });
}

async function writeN0ctUnreadTags(tags) {
  const database = await openN0ctBadgeDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(N0CT_BADGE_STORE, 'readwrite');
    transaction.objectStore(N0CT_BADGE_STORE).put(tags, N0CT_BADGE_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save unread notification state.'));
    transaction.onabort = () => reject(transaction.error || new Error('Saving unread notification state was aborted.'));
  });
}

async function updateN0ctUnreadTags(transform) {
  const database = await openN0ctBadgeDatabase();
  return new Promise((resolve, reject) => {
    // Read and write in one transaction so concurrent push/close events cannot
    // overwrite each other's unread counts.
    const transaction = database.transaction(N0CT_BADGE_STORE, 'readwrite');
    const store = transaction.objectStore(N0CT_BADGE_STORE);
    const request = store.get(N0CT_BADGE_KEY);
    let updated = [];
    request.onsuccess = () => {
      const current = Array.isArray(request.result) ? request.result : [];
      updated = transform(current);
      store.put(updated, N0CT_BADGE_KEY);
    };
    request.onerror = () => reject(request.error || new Error('Could not update unread notification state.'));
    transaction.oncomplete = () => resolve(updated);
    transaction.onerror = () => reject(transaction.error || new Error('Could not update unread notification state.'));
    transaction.onabort = () => reject(transaction.error || new Error('Updating unread notification state was aborted.'));
  });
}

async function syncN0ctPushAppBadge() {
  if (typeof self.navigator?.setAppBadge !== 'function') return;
  try {
    const unreadTags = await readN0ctUnreadTags();
    if (unreadTags.length > 0) {
      await self.navigator.setAppBadge(unreadTags.length);
    } else if (typeof self.navigator.clearAppBadge === 'function') {
      await self.navigator.clearAppBadge();
    }
  } catch (error) {
    // App icon badging is an enhancement; it must never block Web Push delivery.
    console.warn('[N0ctane PWA] Could not update the app icon badge.', error);
  }
}

async function addN0ctUnreadNotification(tag) {
  try {
    await updateN0ctUnreadTags((tags) => tags.includes(tag) ? tags : [...tags, tag].slice(-500));
    await syncN0ctPushAppBadge();
  } catch (error) {
    console.warn('[N0ctane PWA] Could not record an unread notification.', error);
  }
}

async function removeN0ctUnreadNotification(tag) {
  try {
    await updateN0ctUnreadTags((tags) => tags.filter((item) => item !== tag));
    await syncN0ctPushAppBadge();
  } catch (error) {
    console.warn('[N0ctane PWA] Could not update unread notification state.', error);
  }
}

async function clearN0ctUnreadNotifications() {
  try {
    await writeN0ctUnreadTags([]);
  } catch (error) {
    console.warn('[N0ctane PWA] Could not clear unread notification state.', error);
  }
  if (typeof self.navigator?.clearAppBadge === 'function') {
    try {
      await self.navigator.clearAppBadge();
    } catch (error) {
      console.warn('[N0ctane PWA] Could not clear the app icon badge.', error);
    }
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
  const tag = typeof message.tag === 'string' && message.tag
    ? message.tag.slice(0, 120)
    : 'n0ctane-content-update-' + Date.now();

  event.waitUntil((async () => {
    const icons = await getN0ctPushIcons();
    await self.registration.showNotification(title, {
      body,
      icon: icons.icon,
      badge: icons.badge,
      tag,
      renotify: false,
      // Ask the platform to keep the notification visible until the visitor
      // interacts with it. The OS can still override banner/popup preferences.
      requireInteraction: true,
      silent: false,
      vibrate: [180, 80, 180],
      timestamp: Date.now(),
      data: { url: target },
    });
    await addN0ctUnreadNotification(tag);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = n0ctPushTarget(event.notification.data?.url);
  event.waitUntil((async () => {
    await removeN0ctUnreadNotification(event.notification.tag);
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === target && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  })());
});

self.addEventListener('notificationclose', (event) => {
  event.waitUntil((async () => {
    // Replacing an existing notification with the same tag also closes the old
    // instance. Keep the unread entry if its replacement is still displayed.
    const replacements = await self.registration.getNotifications({ tag: event.notification.tag });
    if (replacements.length > 0) return;
    await removeN0ctUnreadNotification(event.notification.tag);
  })());
});

// The installed app sends this when it becomes visible, marking all accumulated
// push notifications as seen and clearing the persistent launcher badge.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'N0CT_CLEAR_APP_BADGE') return;
  event.waitUntil(clearN0ctUnreadNotifications());
});
