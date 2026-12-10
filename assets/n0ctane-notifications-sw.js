/* N0ctane PWA notification polling.
 * Imported by the site's existing service worker; it does not register a second worker.
 */
const N0CT_NOTIFICATION_DB = 'n0ctane-pwa-notifications-v1';
const N0CT_NOTIFICATION_STORE = 'state';
const N0CT_NOTIFICATION_TAG = 'n0ctane-content-updates';
const N0CT_APP_ROOT = new URL('./', self.registration.scope);
const N0CT_NOTIFICATION_CONFIG_URL = new URL('n0ct-notifications.json', N0CT_APP_ROOT);

function n0ctOpenNotificationDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(N0CT_NOTIFICATION_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(N0CT_NOTIFICATION_STORE)) {
        db.createObjectStore(N0CT_NOTIFICATION_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Notification state database could not be opened.'));
  });
}

async function n0ctReadNotificationState(key) {
  const db = await n0ctOpenNotificationDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(N0CT_NOTIFICATION_STORE, 'readonly')
        .objectStore(N0CT_NOTIFICATION_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Notification state could not be read.'));
    });
  } finally {
    db.close();
  }
}

async function n0ctWriteNotificationState(key, value) {
  const db = await n0ctOpenNotificationDb();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(N0CT_NOTIFICATION_STORE, 'readwrite');
      transaction.objectStore(N0CT_NOTIFICATION_STORE).put(value, key);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Notification state could not be saved.'));
      transaction.onabort = () => reject(transaction.error || new Error('Notification state update was aborted.'));
    });
  } finally {
    db.close();
  }
}

function n0ctDecodeEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const point = Number.parseInt(hex, 16);
      return Number.isFinite(point) ? String.fromCodePoint(point) : '';
    })
    .replace(/&#(\d+);/g, (_, number) => {
      const point = Number.parseInt(number, 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function n0ctPlainText(value) {
  return n0ctDecodeEntities(
    String(value ?? '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function n0ctXmlTag(block, tag) {
  const expression = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tag + '\\s*>', 'i');
  return expression.exec(block)?.[1] ?? '';
}

function n0ctXmlLink(block) {
  const rssLink = n0ctXmlTag(block, 'link');
  if (rssLink) return n0ctPlainText(rssLink);
  const atomLink = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  return atomLink?.[1] ?? '';
}

function n0ctParseFeed(xml, feedUrl) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
  return blocks.map((match) => {
    const block = match[2] ?? '';
    const title = n0ctPlainText(n0ctXmlTag(block, 'title'));
    const linkText = n0ctXmlLink(block);
    const guid = n0ctPlainText(n0ctXmlTag(block, 'guid') || n0ctXmlTag(block, 'id'));
    const date = n0ctPlainText(
      n0ctXmlTag(block, 'pubDate') ||
      n0ctXmlTag(block, 'updated') ||
      n0ctXmlTag(block, 'published'),
    );
    if (!title) return null;
    let url = N0CT_APP_ROOT.href;
    try {
      if (linkText) url = new URL(linkText, feedUrl).href;
    } catch {
      // Keep the site root when the feed contains an invalid link.
    }
    return {
      key: guid || url || title,
      title: title.slice(0, 180),
      url,
      date: Date.parse(date) || 0,
    };
  }).filter(Boolean).sort((left, right) => right.date - left.date);
}

function n0ctLocalize(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const language = String(self.navigator.language || '').toLowerCase();
  const shortLanguage = language.split('-')[0];
  return value[language] || value[shortLanguage] || value.en || Object.values(value).find((item) => typeof item === 'string') || '';
}

function n0ctResolveNotificationUrl(href) {
  if (!href) return N0CT_APP_ROOT.href;
  try {
    // Root-relative config links must stay inside the Astro base path.
    const relative = String(href).startsWith('/') ? String(href).replace(/^\/+/, '') : String(href);
    const url = new URL(relative, N0CT_APP_ROOT);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return N0CT_APP_ROOT.href;
    return url.href;
  } catch {
    return N0CT_APP_ROOT.href;
  }
}

function n0ctAnnouncementIsCurrent(item, now = Date.now()) {
  if (item.startDate && now < Date.parse(item.startDate)) return false;
  if (item.endDate) {
    const end = new Date(item.endDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.endDate)) end.setUTCHours(23, 59, 59, 999);
    if (now > end.getTime()) return false;
  }
  return true;
}

async function n0ctShowContentNotification(sender, body, url, tag) {
  if (!body || self.Notification.permission !== 'granted') return;
  await self.registration.showNotification(sender, {
    body: body.slice(0, 180),
    icon: new URL('pwa-192.png', N0CT_APP_ROOT).href,
    badge: new URL('pwa-192.png', N0CT_APP_ROOT).href,
    tag: 'n0ctane-' + tag,
    renotify: false,
    data: { url },
  });
}

function n0ctMergeSeen(previous, current, limit = 160) {
  return [...new Set([...current, ...previous])].slice(0, limit);
}

async function n0ctCheckForContentUpdates() {
  const preferences = await n0ctReadNotificationState('preferences');
  if (
    !preferences ||
    (!preferences.blog && !preferences.announcements) ||
    self.Notification.permission !== 'granted'
  ) return;

  const configResponse = await fetch(N0CT_NOTIFICATION_CONFIG_URL.href, { cache: 'no-store' });
  if (!configResponse.ok) throw new Error('Notification config could not be loaded.');
  const config = await configResponse.json();
  if (config.version !== 1) return;

  const state = await n0ctReadNotificationState('seen') || {
    blogInitialized: false,
    announcementsInitialized: false,
    blog: [],
    announcements: [],
  };

  if (preferences.blog && config.blog?.enabled) {
    try {
      const feedUrl = new URL(config.blog.feedUrl, N0CT_APP_ROOT);
      const response = await fetch(feedUrl.href, { cache: 'no-store' });
      if (!response.ok) throw new Error('Blog RSS feed request failed.');
      const items = n0ctParseFeed(await response.text(), feedUrl.href);
      const seen = new Set(state.blog);
      if (state.blogInitialized) {
        for (const item of items.filter((entry) => !seen.has(entry.key)).slice(0, 4).reverse()) {
          await n0ctShowContentNotification(
            config.blog.sender || 'News',
            item.title,
            item.url,
            'blog-' + item.key,
          );
        }
      }
      state.blog = n0ctMergeSeen(state.blog, items.map((item) => item.key));
      state.blogInitialized = true;
    } catch (error) {
      console.warn('[N0ctane PWA] Blog notification polling failed.', error);
    }
  }

  if (preferences.announcements && config.announcements?.enabled) {
    try {
      const items = (config.announcements.items || [])
        .filter((item) => item && item.id && n0ctAnnouncementIsCurrent(item))
        .map((item) => {
          const body = n0ctPlainText(n0ctLocalize(item.content));
          return {
            key: String(item.id) + ':' + body,
            body,
            url: n0ctResolveNotificationUrl(item.href),
          };
        })
        .filter((item) => item.body);
      const seen = new Set(state.announcements);
      if (state.announcementsInitialized) {
        for (const item of items.filter((entry) => !seen.has(entry.key)).slice(0, 4).reverse()) {
          await n0ctShowContentNotification(
            config.announcements.sender || 'Updates',
            item.body,
            item.url,
            'announcement-' + item.key,
          );
        }
      }
      state.announcements = n0ctMergeSeen(state.announcements, items.map((item) => item.key));
      state.announcementsInitialized = true;
    } catch (error) {
      console.warn('[N0ctane PWA] Announcement notification polling failed.', error);
    }
  }

  await n0ctWriteNotificationState('seen', state);
}

self.addEventListener('message', (event) => {
  const message = event.data;
  if (!message || typeof message !== 'object') return;

  if (message.type === 'N0CT_NOTIFICATION_PREFERENCES') {
    event.waitUntil((async () => {
      const value = message.preferences || {};
      await n0ctWriteNotificationState('preferences', {
        blog: value.blog === true,
        announcements: value.announcements === true,
        intervalMinutes: Math.min(
          1440,
          Math.max(1, Math.floor(Number(value.intervalMinutes ?? (Number(value.intervalHours) * 60)) || 360)),
        ),
      });
      event.ports?.[0]?.postMessage({ ok: true });
    })());
  }

  if (message.type === 'N0CT_CHECK_NOTIFICATIONS') {
    event.waitUntil(n0ctCheckForContentUpdates());
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === N0CT_NOTIFICATION_TAG) {
    event.waitUntil(n0ctCheckForContentUpdates());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = n0ctResolveNotificationUrl(event.notification.data?.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === target && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  })());
});
