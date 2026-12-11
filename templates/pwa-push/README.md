# N0ctane Web Push Worker

A Cloudflare Worker that receives authenticated GitHub deployment webhooks and sends server-originated Web Push notifications to subscribed PWA devices.

## Runtime flow

1. The PWA subscribes through /api/subscribe; subscriptions and channel preferences are stored in Cloudflare KV.
2. GitHub sends a signed workflow_run webhook after the configured deployment workflow completes successfully.
3. The Worker validates the signature, repository, workflow path, branch, and conclusion.
4. It fetches the published n0ct-notifications.json manifest and Blog RSS feed, detects new content, and sends encrypted Web Push.
5. The service worker displays the notification even when the PWA is closed.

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

Before asking questions, the CLI reads `astro.config.*`, `n0ct.config.mjs`, `package.json`, Git metadata, and `.github/workflows/` to suggest project-specific defaults. It combines Astro's `site` and `base` for the published URL, detects the GitHub repository and deployment workflow, and uses the remote default branch and package/Git author email when available.

Detected values appear in square brackets in each prompt. Press Enter to keep a detected value or enter a replacement. The default Worker name is `<project-name>-push`; delivery and dead-letter queues use that Worker name too. An existing non-template Worker name is retained as the default.

The command creates a project-scoped KV namespace named `<project>-SUBSCRIPTIONS` and delivery queues named after the Worker. The Wrangler binding remains `SUBSCRIPTIONS` inside the Worker config. It also generates VAPID and webhook secrets, deploys this Worker, registers the GitHub webhook when GitHub CLI (gh) is authenticated, and writes the Worker URL to n0ct.config.mjs.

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
