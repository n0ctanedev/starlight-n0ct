# N0ctane Web Push Worker

A Cloudflare Worker that receives authenticated GitHub deployment webhooks and sends server-originated Web Push notifications to subscribed PWA devices.

## Runtime flow

1. The PWA subscribes through /api/subscribe; subscriptions and channel preferences are stored in Cloudflare KV.
2. GitHub sends a signed workflow_run webhook after the configured deployment workflow completes successfully.
3. The Worker validates the signature, repository, workflow path, branch, and conclusion.
4. It fetches the published n0ct-notifications.json manifest and Blog RSS feed, detects new content, and sends encrypted Web Push. Published assets are fetched with cache-busting and bounded retries to tolerate GitHub Pages/CDN propagation immediately after a successful workflow.
5. The service worker displays the notification even when the PWA is closed.

The first successful scan seeds existing Blog URLs and announcement ID/content pairs without notifying subscribers about historical content. Later scans notify only newly discovered entries. The `/health` response exposes a safe `lastSync` summary with scan counts and queue-accepted message counts, and a `lastWebhook` summary showing the last webhook match and processing state; neither returns subscription endpoints or secret values.

Webhook delivery IDs are considered complete only after the content scan succeeds. Legacy pre-scan markers from earlier Worker versions are treated as retryable, and scan errors are recorded in `lastSync.status = "failed"` so a failed feed fetch cannot be silently mistaken for a completed scan.

The Worker does not poll the site or use Periodic Background Sync. A Cloudflare Queue handles fan-out and retries so a single webhook invocation does not have to send every push request itself.

## Required secrets

- WEBHOOK_SECRET: random secret shared with the GitHub webhook.
- VAPID_PRIVATE_KEY: private P-256 VAPID key. Never commit it.

The public VAPID key is stored in Worker vars and exposed only by /api/config.

## Deployment

Use the project CLI from the documentation project root:

~~~sh
n0ct pwa push setup
~~~

The command creates the KV namespace and delivery queue, generates VAPID and webhook secrets, deploys this Worker, registers the GitHub webhook when GitHub CLI (gh) is authenticated, and writes the Worker URL to n0ct.config.mjs.

If GitHub CLI is unavailable, add a repository webhook manually:

- Payload URL: https://YOUR-WORKER.workers.dev/webhook
- Content type: application/json
- Secret: the generated webhook secret printed by the CLI
- Event: Workflow runs only

The workflow path and branch must match DEPLOY_WORKFLOW and DEPLOY_BRANCH in wrangler.jsonc.

## Local development

~~~sh
npm install
npx wrangler dev
~~~

Set local secrets in .dev.vars (never commit it), and use a public HTTPS tunnel to test GitHub webhooks. Use /health to check Worker availability.
