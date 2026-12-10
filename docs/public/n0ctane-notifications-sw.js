/* N0ctane server-originated Web Push notifications.
 * Imported by the site's existing service worker; it does not register a second worker.
 */
const N0CT_PUSH_APP_ROOT = new URL('./', self.registration.scope);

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
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: new URL('pwa-192.png', N0CT_PUSH_APP_ROOT).href,
    badge: new URL('pwa-192.png', N0CT_PUSH_APP_ROOT).href,
    tag: typeof message.tag === 'string' ? message.tag.slice(0, 120) : 'n0ctane-content-update',
    renotify: false,
    data: { url: target },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = n0ctPushTarget(event.notification.data?.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === target && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  })());
});
