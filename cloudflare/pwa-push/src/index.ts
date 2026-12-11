import {
  buildPushPayload,
  type PushSubscription,
  type VapidKeys,
} from '@block65/webcrypto-web-push';

interface StoredSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
  preferences: { blog: boolean; announcements: boolean };
}

interface PushQueueMessage {
  subscription: StoredSubscription;
  message: { title: string; body: string; url: string; tag: string };
}

interface QueueBatchMessage {
  body: PushQueueMessage;
  ack(): void;
  retry(): void;
}

interface QueueBatch {
  messages: QueueBatchMessage[];
}

interface Env {
  SUBSCRIPTIONS: {
    get<T = unknown>(key: string, type?: 'json'): Promise<T | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  };
  PUSH_QUEUE: { sendBatch(messages: Array<{ body: PushQueueMessage }>): Promise<void> };
  WEBHOOK_SECRET: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_SUBJECT: string;
  SITE_URL: string;
  GITHUB_REPOSITORY: string;
  DEPLOY_WORKFLOW: string;
  DEPLOY_BRANCH: string;
}

interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface NotificationManifest {
  version: number;
  blog?: { enabled: boolean; sender?: string; feedUrl: string };
  announcements?: {
    enabled: boolean;
    sender?: string;
    items?: Array<{
      id: string;
      content: string | Record<string, string>;
      href?: string;
      startDate?: string;
      endDate?: string;
    }>;
  };
}

const encoder = new TextEncoder();
const json = (value: unknown, status = 200, headers: HeadersInit = {}) => {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(value), { status, headers: responseHeaders });
};

function siteOrigin(env: Env) {
  return new URL(env.SITE_URL).origin;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  return {
    'access-control-allow-origin': origin === siteOrigin(env) ? origin : siteOrigin(env),
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

function withCors(response: Response, request: Request, env: Env) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders(request, env))) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function verifyGitHubSignature(body: string, signature: string | null, secret: string) {
  if (!signature?.startsWith('sha256=')) return false;
  const hex = signature.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(hex)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signatureBytes = Uint8Array.from(hex.match(/.{2}/g) || [], (part) => Number.parseInt(part, 16));
  return crypto.subtle.verify('HMAC', key, signatureBytes, encoder.encode(body));
}

function isAllowedOrigin(request: Request, env: Env) {
  return request.headers.get('Origin') === siteOrigin(env);
}

function cleanText(value: unknown) {
  return String(value ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)))
    .replace(/&#x([\da-f]+);/gi, (_, value) => String.fromCodePoint(Number.parseInt(value, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function xmlTag(block: string, name: string) {
  const match = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '\\s*>', 'i').exec(block);
  return match?.[1] ?? '';
}

function parseFeed(xml: string, feedUrl: string) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)]
    .flatMap((match) => {
      const block = match[2] ?? '';
      const title = cleanText(xmlTag(block, 'title'));
      if (!title) return [];
      const linkText = cleanText(xmlTag(block, 'link'))
        || /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?\s*>/i.exec(block)?.[1]
        || '';
      const guid = cleanText(xmlTag(block, 'guid') || xmlTag(block, 'id'));
      const date = cleanText(xmlTag(block, 'pubDate') || xmlTag(block, 'updated') || xmlTag(block, 'published'));
      let url = feedUrl;
      try { if (linkText) url = new URL(linkText, feedUrl).href; } catch {}
      return [{ key: guid || url || title, title: title.slice(0, 180), url, date: Date.parse(date) || 0 }];
    })
    .sort((left, right) => right.date - left.date);
}

function localizedContent(value: string | Record<string, string>) {
  if (typeof value === 'string') return cleanText(value);
  return cleanText(value.en || Object.values(value).find((entry) => typeof entry === 'string') || '');
}

function announcementIsCurrent(item: { startDate?: string; endDate?: string }, now = Date.now()) {
  if (item.startDate && now < Date.parse(item.startDate)) return false;
  if (item.endDate) {
    const end = new Date(item.endDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.endDate)) end.setUTCHours(23, 59, 59, 999);
    if (now > end.getTime()) return false;
  }
  return true;
}

async function getSubscriptions(env: Env) {
  return await env.SUBSCRIPTIONS.get<StoredSubscription[]>('subscriptions', 'json') || [];
}

async function deliver(
  env: Env,
  subscription: StoredSubscription,
  message: { title: string; body: string; url: string; tag: string },
) {
  const vapid: VapidKeys = {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
  const payload = await buildPushPayload({
    data: JSON.stringify(message),
    options: { ttl: 60 * 60 * 24 },
  }, subscription as PushSubscription, vapid);
  const response = await fetch(subscription.endpoint, payload);
  // 401/403 are permanent for a subscription bound to a different VAPID key;
  // 404/410 mean the browser push endpoint is gone. Remove all four from KV.
  if ([401, 403, 404, 410].includes(response.status)) return response.status;
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 240);
    throw new Error('Push service returned HTTP ' + response.status + (detail ? ': ' + detail : ''));
  }
  return null;
}

async function notifyChannel(
  env: Env,
  channel: 'blog' | 'announcements',
  sender: string,
  items: Array<{ key: string; body: string; url: string }>,
) {
  if (!items.length) return 0;
  const subscriptions = await getSubscriptions(env);
  const messages: Array<{ body: PushQueueMessage }> = [];
  for (const item of items.slice(0, 5)) {
    for (const subscription of subscriptions) {
      if (!subscription.preferences?.[channel]) continue;
      messages.push({
        body: {
          subscription,
          message: {
            title: sender,
            body: item.body,
            url: item.url,
            tag: 'n0ct-' + channel + '-' + (await sha256(item.key)).slice(0, 20),
          },
        },
      });
    }
  }
  for (let index = 0; index < messages.length; index += 100) {
    await env.PUSH_QUEUE.sendBatch(messages.slice(index, index + 100));
  }
  return messages.length;
}

async function fetchPublished(url: string, label: string) {
  const retryDelays = [0, 1500, 3500, 7000];
  let lastError: unknown;
  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    if (retryDelays[attempt]) {
      await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
    }
    try {
      const target = new URL(url);
      // A unique query key avoids stale GitHub Pages/CDN responses immediately
      // after the deployment workflow reports success.
      target.searchParams.set('_n0ct_push_refresh', Date.now() + '-' + attempt);
      const response = await fetch(target, {
        headers: {
          'cache-control': 'no-cache, no-store, max-age=0',
          pragma: 'no-cache',
        },
      });
      if (!response.ok) {
        throw new Error(label + ' returned HTTP ' + response.status);
      }
      return response;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    'Could not fetch published ' + label + ' after ' + retryDelays.length
    + ' attempts: ' + String(lastError),
  );
}

async function readManifest(env: Env) {
  const base = env.SITE_URL.endsWith('/') ? env.SITE_URL : env.SITE_URL + '/';
  const response = await fetchPublished(
    new URL('n0ct-notifications.json', base).href,
    'notification manifest',
  );
  const manifest = await response.json() as NotificationManifest;
  if (manifest.version !== 2) throw new Error('Unsupported notification manifest version.');
  return { base, manifest };
}

async function processPublishedSite(env: Env) {
  const { base, manifest } = await readManifest(env);
  const summary = {
    blog: { enabled: Boolean(manifest.blog?.enabled), scanned: 0, fresh: 0, queued: 0 },
    announcements: { enabled: Boolean(manifest.announcements?.enabled), scanned: 0, fresh: 0, queued: 0 },
  };

  if (manifest.blog?.enabled && manifest.blog.feedUrl) {
    const feedUrl = new URL(manifest.blog.feedUrl, base).href;
    const response = await fetchPublished(feedUrl, 'Blog RSS feed');
    const items = parseFeed(await response.text(), feedUrl);
    const key = 'state:blog';
    const previous = await env.SUBSCRIPTIONS.get<string[]>(key, 'json');
    const seen = new Set(previous || []);
    const fresh = previous
      ? items.filter((item) => !seen.has(item.key)).slice(0, 5).reverse()
      : [];
    summary.blog.scanned = items.length;
    summary.blog.fresh = fresh.length;
    summary.blog.queued = await notifyChannel(env, 'blog', manifest.blog.sender || 'News', fresh.map((item) => ({
      key: item.key,
      body: item.title,
      url: item.url,
    })));
    await env.SUBSCRIPTIONS.put(key, JSON.stringify([...items.map((item) => item.key), ...(previous || [])].slice(0, 250)));
  }

  if (manifest.announcements?.enabled) {
    const items = (manifest.announcements.items || [])
      .filter((item) => item?.id && announcementIsCurrent(item))
      .map((item) => ({
        key: String(item.id) + ':' + localizedContent(item.content),
        body: localizedContent(item.content),
        url: new URL(String(item.href || './').replace(/^\/+/, ''), base).href,
      }))
      .filter((item) => item.body);
    const key = 'state:announcements';
    const previous = await env.SUBSCRIPTIONS.get<string[]>(key, 'json');
    const seen = new Set(previous || []);
    const fresh = previous
      ? items.filter((item) => !seen.has(item.key)).slice(0, 5).reverse()
      : [];
    summary.announcements.scanned = items.length;
    summary.announcements.fresh = fresh.length;
    summary.announcements.queued = await notifyChannel(env, 'announcements', manifest.announcements.sender || 'Updates', fresh);
    await env.SUBSCRIPTIONS.put(key, JSON.stringify([...items.map((item) => item.key), ...(previous || [])].slice(0, 250)));
  }

  const syncSummary = { ...summary, completedAt: new Date().toISOString() };
  await env.SUBSCRIPTIONS.put('state:last-sync', JSON.stringify(syncSummary));
  return syncSummary;
}

async function handleWebhook(request: Request, env: Env, context: WorkerContext) {
  const rawBody = await request.text();
  if (!await verifyGitHubSignature(rawBody, request.headers.get('X-Hub-Signature-256'), env.WEBHOOK_SECRET)) {
    return new Response('Invalid webhook signature.', { status: 401 });
  }

  const event = request.headers.get('X-GitHub-Event');
  let payload: any;
  try { payload = JSON.parse(rawBody); } catch { return new Response('Invalid JSON.', { status: 400 }); }

  const workflowRun = payload.workflow_run;
  const repository = String(payload.repository?.full_name || '').toLowerCase();
  const expectedRepository = env.GITHUB_REPOSITORY.toLowerCase();
  const normalizeWorkflowPath = (value: unknown) => typeof value === 'string'
    ? value.split('@')[0].replace(/^\/+/, '').toLowerCase()
    : '';
  const expectedWorkflowPath = normalizeWorkflowPath(env.DEPLOY_WORKFLOW);
  const expectedWorkflowFile = expectedWorkflowPath.split('/').pop();
  const reportedWorkflowPaths = [
    workflowRun?.path,
    payload.workflow?.path,
    workflowRun?.workflow?.path,
  ].map(normalizeWorkflowPath).filter(Boolean);
  const workflowPathMatches = reportedWorkflowPaths.some((path) =>
    path === expectedWorkflowPath || path === expectedWorkflowFile
  );
  const reportedBranch = String(workflowRun?.head_branch || '').replace(/^refs\/heads\//, '');
  const expectedBranch = env.DEPLOY_BRANCH.replace(/^refs\/heads\//, '');
  const repositoryMatches = repository === expectedRepository;
  const actionMatches = event === 'workflow_run' && payload.action === 'completed';
  const conclusionMatches = workflowRun?.conclusion === 'success';
  const branchMatches = reportedBranch === expectedBranch;
  const successfulDeploy = repositoryMatches && actionMatches && conclusionMatches
    && branchMatches && workflowPathMatches;

  const diagnostic = {
    receivedAt: new Date().toISOString(),
    event: event || null,
    action: payload.action || null,
    repository: payload.repository?.full_name || null,
    repositoryMatches,
    workflowPath: reportedWorkflowPaths[0] || null,
    workflowPathCandidates: reportedWorkflowPaths,
    expectedWorkflowPath: env.DEPLOY_WORKFLOW,
    workflowPathMatches,
    headBranch: workflowRun?.head_branch || null,
    expectedBranch: env.DEPLOY_BRANCH,
    branchMatches,
    conclusion: workflowRun?.conclusion || null,
    accepted: successfulDeploy,
    reason: !repositoryMatches ? 'repository mismatch'
      : !actionMatches ? 'not a completed workflow_run event'
      : !conclusionMatches ? 'workflow conclusion was not success'
      : !branchMatches ? 'branch mismatch'
      : !workflowPathMatches ? 'workflow path mismatch'
      : 'deployment accepted',
  };
  await env.SUBSCRIPTIONS.put('debug:last-webhook', JSON.stringify(diagnostic), { expirationTtl: 60 * 60 * 24 });

  if (!repositoryMatches) return new Response('Repository ignored.', { status: 202 });
  if (!successfulDeploy) {
    console.log('[N0ctane Push] GitHub webhook ignored:', diagnostic);
    return new Response('Event ignored: ' + diagnostic.reason, { status: 202 });
  }

  const deliveryId = request.headers.get('X-GitHub-Delivery');
  const deliveryKey = deliveryId ? 'delivery:' + deliveryId : undefined;
  if (deliveryKey) {
    const storedDelivery = await env.SUBSCRIPTIONS.get<string>(deliveryKey);
    if (storedDelivery) {
      let parsedDelivery: { status?: string } | undefined;
      try { parsedDelivery = JSON.parse(storedDelivery); } catch {}
      // Only the explicit post-scan marker is final. Older Worker versions wrote
      // the plain string "1" before scanning; treat those as recoverable leases.
      if (parsedDelivery?.status === 'processed') {
        return new Response('Already processed.', { status: 202 });
      }
    }
  }

  // Do not permanently mark a delivery before scanning the published site.
  // Legacy pending markers are retryable, and failures are written to KV for
  // visibility in /health rather than being silently lost in a background task.
  context.waitUntil((async () => {
    const startedAt = new Date().toISOString();
    await env.SUBSCRIPTIONS.put('state:last-sync', JSON.stringify({
      status: 'running',
      startedAt,
      trigger: 'github-workflow-run',
      workflowPath: env.DEPLOY_WORKFLOW,
    }));
    await env.SUBSCRIPTIONS.put('debug:last-webhook', JSON.stringify({
      ...diagnostic,
      processing: 'running',
      deliveryId: deliveryId || null,
    }), { expirationTtl: 60 * 60 * 24 });
    try {
      const summary = await processPublishedSite(env);
      const completedAt = new Date().toISOString();
      const completedSummary = { ...summary, status: 'completed', startedAt, completedAt };
      await env.SUBSCRIPTIONS.put('state:last-sync', JSON.stringify(completedSummary));
      if (deliveryKey) {
        await env.SUBSCRIPTIONS.put(
          deliveryKey,
          JSON.stringify({ status: 'processed', completedAt }),
          { expirationTtl: 60 * 60 * 24 * 7 },
        );
      }
      await env.SUBSCRIPTIONS.put('debug:last-webhook', JSON.stringify({
        ...diagnostic,
        processing: 'completed',
        completedAt,
        summary: {
          blog: summary.blog,
          announcements: summary.announcements,
        },
        deliveryId: deliveryId || null,
      }), { expirationTtl: 60 * 60 * 24 });
      console.log('[N0ctane Push] Deployment content scan completed:', summary);
    } catch (error) {
      const failedAt = new Date().toISOString();
      const message = error instanceof Error ? error.message : String(error);
      const failure = {
        status: 'failed',
        startedAt,
        failedAt,
        trigger: 'github-workflow-run',
        workflowPath: env.DEPLOY_WORKFLOW,
        error: message.slice(0, 1000),
      };
      await env.SUBSCRIPTIONS.put('state:last-sync', JSON.stringify(failure));
      await env.SUBSCRIPTIONS.put('debug:last-webhook', JSON.stringify({
        ...diagnostic,
        processing: 'failed',
        failedAt,
        error: message.slice(0, 1000),
        deliveryId: deliveryId || null,
      }), { expirationTtl: 60 * 60 * 24 });
      console.error('[N0ctane Push] Deployment content scan failed; delivery remains retryable:', message);
    }
  })());
  return new Response('Deployment accepted.', { status: 202 });
}

async function handleQueue(batch: QueueBatch, env: Env) {
  const invalidSubscriptions = new Set<string>();
  const permanentRejections: Array<{ title: string; tag: string; endpointHost: string; status: number }> = [];
  const failures: Array<{ title: string; tag: string; endpointHost: string; error: string }> = [];
  let delivered = 0;
  await Promise.all(batch.messages.map(async (entry) => {
    const endpointHost = (() => {
      try { return new URL(entry.body.subscription.endpoint).host; } catch { return 'invalid-endpoint'; }
    })();
    try {
      const rejectionStatus = await deliver(env, entry.body.subscription, entry.body.message);
      if (rejectionStatus !== null) {
        invalidSubscriptions.add(entry.body.subscription.endpoint);
        permanentRejections.push({
          title: entry.body.message.title,
          tag: entry.body.message.tag,
          endpointHost,
          status: rejectionStatus,
        });
      } else {
        delivered++;
      }
      entry.ack();
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : String(error);
      const safeMessage = rawMessage
        .split('https://').join('[push endpoint]')
        .split('http://').join('[push endpoint]')
        .slice(0, 500);
      failures.push({
        title: entry.body.message.title,
        tag: entry.body.message.tag,
        endpointHost,
        error: safeMessage,
      });
      console.error('[N0ctane Push] Queue delivery failed:', endpointHost, safeMessage);
      entry.retry();
    }
  }));
  if (invalidSubscriptions.size) {
    const subscriptions = await getSubscriptions(env);
    await env.SUBSCRIPTIONS.put(
      'subscriptions',
      JSON.stringify(subscriptions.filter((entry) => !invalidSubscriptions.has(entry.endpoint))),
    );
  }
  await env.SUBSCRIPTIONS.put('state:last-delivery', JSON.stringify({
    completedAt: new Date().toISOString(),
    batchSize: batch.messages.length,
    delivered,
    removedSubscriptions: invalidSubscriptions.size,
    permanentRejections: permanentRejections.slice(0, 8),
    retried: failures.length,
    failures: failures.slice(0, 8),
  }));
}

export default {
  async queue(batch: QueueBatch, env: Env): Promise<void> {
    await handleQueue(batch, env);
  },
  async fetch(request: Request, env: Env, context: WorkerContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return withCors(new Response(null, { status: 204 }), request, env);

    if (url.pathname === '/health' && request.method === 'GET') {
      const [lastSync, lastWebhook, lastDelivery] = await Promise.all([
        env.SUBSCRIPTIONS.get<Record<string, unknown>>('state:last-sync', 'json'),
        env.SUBSCRIPTIONS.get<Record<string, unknown>>('debug:last-webhook', 'json'),
        env.SUBSCRIPTIONS.get<Record<string, unknown>>('state:last-delivery', 'json'),
      ]);
      return json({
        ok: true,
        service: 'n0ctane-web-push',
        lastSync: lastSync || null,
        lastWebhook: lastWebhook || null,
        lastDelivery: lastDelivery || null,
      });
    }

    if (url.pathname === '/webhook' && request.method === 'POST') {
      return handleWebhook(request, env, context);
    }

    if (url.pathname === '/api/config' && request.method === 'GET') {
      return withCors(json({ publicKey: env.VAPID_PUBLIC_KEY }), request, env);
    }

    if (url.pathname === '/api/subscribe' && request.method === 'POST') {
      if (!isAllowedOrigin(request, env)) return withCors(json({ error: 'Origin not allowed.' }, 403), request, env);
      let body: any;
      try { body = await request.json(); } catch { return withCors(json({ error: 'Invalid JSON.' }, 400), request, env); }
      const subscription = body.subscription as StoredSubscription | undefined;
      if (
        !subscription || typeof subscription.endpoint !== 'string'
        || !subscription.endpoint.startsWith('https://')
        || typeof subscription.keys?.p256dh !== 'string'
        || typeof subscription.keys?.auth !== 'string'
      ) return withCors(json({ error: 'Invalid PushSubscription.' }, 400), request, env);
      const stored: StoredSubscription = {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        keys: subscription.keys,
        preferences: {
          blog: body.preferences?.blog === true,
          announcements: body.preferences?.announcements === true,
        },
      };
      const subscriptions = await getSubscriptions(env);
      const updated = subscriptions.filter((entry) => entry.endpoint !== stored.endpoint);
      updated.push(stored);
      await env.SUBSCRIPTIONS.put('subscriptions', JSON.stringify(updated));
      return withCors(json({ ok: true }), request, env);
    }

    if (url.pathname === '/api/unsubscribe' && request.method === 'POST') {
      if (!isAllowedOrigin(request, env)) return withCors(json({ error: 'Origin not allowed.' }, 403), request, env);
      let body: any;
      try { body = await request.json(); } catch { return withCors(json({ error: 'Invalid JSON.' }, 400), request, env); }
      if (typeof body.endpoint !== 'string' || !body.endpoint.startsWith('https://')) {
        return withCors(json({ error: 'Invalid endpoint.' }, 400), request, env);
      }
      const subscriptions = await getSubscriptions(env);
      await env.SUBSCRIPTIONS.put('subscriptions', JSON.stringify(subscriptions.filter((entry) => entry.endpoint !== body.endpoint)));
      return withCors(json({ ok: true }), request, env);
    }

    return withCors(json({ error: 'Not found.' }, 404), request, env);
  },
};
