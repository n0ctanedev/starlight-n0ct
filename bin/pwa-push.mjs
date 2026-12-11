import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setPwaPushEndpoint } from './add-feature.mjs';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const templateRoot = join(packageRoot, 'templates', 'pwa-push');

function ask(question, fallback) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return Promise.resolve(fallback);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  return terminal.question(question + ' [' + fallback + ']: ')
    .then((answer) => answer.trim() || fallback)
    .finally(() => terminal.close());
}

function run(command, args, cwd, input) {
  return new Promise((resolvePromise, rejectPromise) => {
    const hasInput = typeof input === 'string' && input.length > 0;
    const child = spawn(command, args, {
      cwd,
      stdio: input === undefined ? 'inherit' : [hasInput ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    let stdout = '';
    let stderr = '';
    if (input !== undefined) {
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      if (hasInput) child.stdin.end(input);
    }
    child.once('error', (error) => rejectPromise(new Error('Could not start ' + command + ': ' + error.message)));
    child.once('close', (code) => {
      if (code === 0) resolvePromise({ stdout, stderr });
      else rejectPromise(new Error(command + ' exited with code ' + (code ?? 'unknown') + '.\n' + stderr + '\n' + stdout));
    });
  });
}

function parseGitHubRepository(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const raw = value.trim().replace(/^git\+/, '');
  const match = /(?:github\.com[:/])([^/\s?#]+)\/([^/\s?#]+?)(?:\.git)?(?:[?#].*)?$/i.exec(raw);
  if (!match) return '';
  const repository = match[1] + '/' + match[2].replace(/\.git$/i, '');
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ? repository : '';
}

async function detectRepository(directory) {
  try {
    const { stdout } = await run('git', ['remote', 'get-url', 'origin'], directory, '');
    return parseGitHubRepository(stdout.trim());
  } catch {
    return '';
  }
}

function normalizeProjectName(value) {
  const raw = String(value ?? '').trim().replace(/^@[^/]+\//, '').split('/').at(-1) ?? '';
  return raw.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-')
    .slice(0, 48) || 'n0ctane-docs';
}

function asRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {};
}

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return {};
  }
}

async function importDefaultConfig(path) {
  try {
    const loaded = await import(pathToFileURL(path).href);
    let config = loaded.default ?? loaded.config ?? {};
    if (typeof config === 'function') {
      const mode = process.env.NODE_ENV || 'production';
      config = await config({
        mode,
        command: mode === 'development' ? 'dev' : 'build',
        isDev: mode === 'development',
        isProduction: mode !== 'development',
      });
    }
    return asRecord(config);
  } catch {
    return {};
  }
}

function validSiteUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
      return undefined;
    }
    if (url.hostname.endsWith('example.com') || url.hostname.endsWith('example.org') || url.search || url.hash) {
      return undefined;
    }
    return url;
  } catch {
    return undefined;
  }
}

function withBasePath(siteValue, baseValue = '/') {
  const site = validSiteUrl(String(siteValue ?? ''));
  if (!site) return '';
  const base = String(baseValue || '/').trim();
  if (!base || base === '/') return site.origin + '/';
  if (/[?#\\\s\u0000-\u001f]/.test(base)) return '';
  const path = base.startsWith('/') ? base : '/' + base;
  return new URL(path.replace(/\/+$/, '') + '/', site.origin).href;
}

function emailFrom(value) {
  if (value && typeof value === 'object' && typeof value.email === 'string') {
    return emailFrom(value.email);
  }
  if (typeof value !== 'string') return '';
  const bracketed = /<([^<>\s]+@[^<>\s]+)>/.exec(value)?.[1];
  const email = bracketed || (/^[^\s<>]+@[^\s<>]+$/.test(value.trim()) ? value.trim() : '');
  return email && !/example\.(?:com|org)$/i.test(email) ? email : '';
}

function inferGitHubPagesRepository(siteUrl) {
  if (!siteUrl) return '';
  try {
    const url = new URL(siteUrl);
    const suffix = '.github.io';
    if (!url.hostname.toLowerCase().endsWith(suffix)) return '';
    const owner = url.hostname.slice(0, -suffix.length);
    if (!owner) return '';
    const firstPathSegment = url.pathname.split('/').filter(Boolean)[0];
    return owner + '/' + (firstPathSegment || owner + '.github.io');
  } catch {
    return '';
  }
}

async function detectDeploymentWorkflow(directory) {
  const workflowsDirectory = join(directory, '.github', 'workflows');
  let files = [];
  try {
    files = (await readdir(workflowsDirectory))
      .filter((file) => /\.ya?ml$/i.test(file))
      .sort();
  } catch {
    return '.github/workflows/docs.yml';
  }

  const candidates = [];
  for (const file of files) {
    const path = join(workflowsDirectory, file);
    let source = '';
    try { source = await readFile(path, 'utf8'); } catch { continue; }
    let score = 0;
    if (/actions\/deploy-pages@/i.test(source)) score += 100;
    if (/actions\/upload-pages-artifact@/i.test(source)) score += 90;
    if (/peaceiris\/actions-gh-pages@/i.test(source)) score += 80;
    if (/actions\/configure-pages@/i.test(source)) score += 30;
    if (/astro\s+(?:build|check)|npm\s+run\s+(?:docs:build|build)/i.test(source)) score += 15;
    if (/deploy|pages|docs/i.test(file)) score += 5;
    if (file === 'docs.yml') score += 3;
    if (file === 'n0ct-pwa-push.yml') score = 0;
    if (score > 0) candidates.push({ path: '.github/workflows/' + file, score });
  }
  candidates.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return candidates[0]?.path || (files.includes('docs.yml') ? '.github/workflows/docs.yml' : '.github/workflows/docs.yml');
}

async function detectDeploymentBranch(directory) {
  try {
    const { stdout } = await run('git', ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], directory, '');
    const branch = stdout.trim().replace(/^origin\//, '');
    if (branch) return branch;
  } catch {}
  try {
    const { stdout } = await run('git', ['branch', '--show-current'], directory, '');
    if (stdout.trim()) return stdout.trim();
  } catch {}
  return 'main';
}

/**
 * Detect useful defaults from the initialized project before asking setup
 * questions. Astro's site + base form the published URL; Git/package metadata
 * provide the repository and maintainer contact; project package name provides
 * the default Cloudflare Worker slug.
 */
export async function detectPwaPushDefaults(directory = '.') {
  const projectDirectory = resolve(directory);
  const packageJson = await readJson(join(projectDirectory, 'package.json'));
  const n0ctConfig = await importDefaultConfig(join(projectDirectory, 'n0ct.config.mjs'));
  const astroConfig = await (async () => {
    for (const filename of ['astro.config.mjs', 'astro.config.js', 'astro.config.cjs', 'astro.config.mts', 'astro.config.cts', 'astro.config.ts']) {
      const path = join(projectDirectory, filename);
      if (existsSync(path)) return importDefaultConfig(path);
    }
    return {};
  })();

  const projectName = normalizeProjectName(
    packageJson.name || n0ctConfig.projectName || n0ctConfig.title || basename(projectDirectory),
  );
  const astroSite = astroConfig.site || process.env.SITE_URL;
  const astroBase = astroConfig.base ?? process.env.BASE_PATH ?? '/';
  const detectedSiteUrl = withBasePath(astroSite, astroBase)
    || (() => {
      for (const candidate of [n0ctConfig.siteUrl, n0ctConfig.site, packageJson.homepage]) {
        const url = validSiteUrl(typeof candidate === 'string' ? candidate : '');
        if (url) return url.href.endsWith('/') ? url.href : url.href + '/';
      }
      return '';
    })();

  const gitRepository = await detectRepository(projectDirectory);
  const metadataRepository = parseGitHubRepository(
    typeof packageJson.repository === 'string'
      ? packageJson.repository
      : packageJson.repository?.url,
  );
  const configuredRepository = parseGitHubRepository(
    n0ctConfig.repository || n0ctConfig.github?.repository,
  );
  const repository = gitRepository || metadataRepository || configuredRepository
    || inferGitHubPagesRepository(detectedSiteUrl);

  const contact = emailFrom(packageJson.author) || emailFrom(n0ctConfig.author);
  let gitEmail = '';
  if (!contact) {
    try {
      const result = await run('git', ['config', 'user.email'], projectDirectory, '');
      gitEmail = emailFrom(result.stdout.trim());
    } catch {}
  }

  return {
    projectName,
    siteUrl: detectedSiteUrl,
    repository,
    workflow: await detectDeploymentWorkflow(projectDirectory),
    branch: await detectDeploymentBranch(projectDirectory),
    subject: contact || gitEmail ? 'mailto:' + (contact || gitEmail) : '',
  };
}

function isTemplateWorkerConfig(config) {
  return !config?.name
    || config.vars?.SITE_URL === 'https://docs.example.com/'
    || config.vars?.GITHUB_REPOSITORY === 'owner/repository'
    || config.kv_namespaces?.some((namespace) => namespace.id === 'REPLACE_WITH_KV_NAMESPACE_ID');
}

export function getDefaultWorkerName(projectName, existingConfig = {}) {
  const existingName = !isTemplateWorkerConfig(existingConfig) && typeof existingConfig.name === 'string'
    ? existingConfig.name
    : '';
  return existingName || normalizeProjectName(projectName) + '-push';
}

export function getSubscriptionsNamespaceName(projectName) {
  return normalizeProjectName(projectName) + '-SUBSCRIPTIONS';
}

export function parseKvNamespaceId(output) {
  if (typeof output !== 'string') return '';
  const trimmed = output.trim();
  if (!trimmed) return '';

  // Wrangler's human-readable output is typically:
  // "Success! Created namespace ... with ID \"<32-char-id>\"".
  // It does not include a colon or equals sign after "ID".
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart));
      const id = parsed?.id || parsed?.namespace?.id || parsed?.kv_namespaces?.[0]?.id;
      if (typeof id === 'string' && /^[a-f0-9]{32}$/i.test(id)) return id;
    } catch {}
  }

  return /\bid\b[^a-f0-9]*([a-f0-9]{32})\b/i.exec(trimmed)?.[1] ?? '';
}

export function buildWorkerConfig({
  workerName, siteUrl, repository, workflow, branch, subject, publicKey, namespaceId, queueName, deadLetterQueue,
  compatibilityDate = new Date().toISOString().slice(0, 10),
}) {
  const publishedUrl = new URL(siteUrl);
  return {
    $schema: 'node_modules/wrangler/config-schema.json',
    name: workerName,
    main: 'src/index.ts',
    compatibility_date: compatibilityDate,
    vars: {
      SITE_URL: publishedUrl.href.endsWith('/') ? publishedUrl.href : publishedUrl.href + '/',
      GITHUB_REPOSITORY: repository,
      DEPLOY_WORKFLOW: workflow,
      DEPLOY_BRANCH: branch,
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_SUBJECT: subject,
    },
    kv_namespaces: [{ binding: 'SUBSCRIPTIONS', id: namespaceId }],
    queues: {
      producers: [{ binding: 'PUSH_QUEUE', queue: queueName }],
      consumers: [{ queue: queueName, max_batch_size: 20, max_batch_timeout: 1, max_retries: 5, dead_letter_queue: deadLetterQueue }],
    },
  };
}

export function validateWorkerConfig(config) {
  const problems = [];
  const vars = config?.vars ?? {};
  const namespace = config?.kv_namespaces?.find((entry) => entry.binding === 'SUBSCRIPTIONS');
  const producer = config?.queues?.producers?.find((entry) => entry.binding === 'PUSH_QUEUE');
  const consumer = config?.queues?.consumers?.find((entry) => entry.queue === producer?.queue);
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(config?.name ?? '')) problems.push('a valid Worker name');
  if (!validSiteUrl(vars.SITE_URL) || vars.SITE_URL.includes('example.com')) problems.push('a real SITE_URL');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(vars.GITHUB_REPOSITORY ?? '') || vars.GITHUB_REPOSITORY === 'owner/repository') problems.push('a real GITHUB_REPOSITORY');
  if (!/^\.github\/workflows\/.+\.ya?ml$/.test(vars.DEPLOY_WORKFLOW ?? '')) problems.push('a valid DEPLOY_WORKFLOW');
  if (!/^[A-Za-z0-9._/-]+$/.test(vars.DEPLOY_BRANCH ?? '')) problems.push('a valid DEPLOY_BRANCH');
  if (!vars.VAPID_PUBLIC_KEY || vars.VAPID_PUBLIC_KEY.length < 80) problems.push('a generated VAPID_PUBLIC_KEY');
  if (!vars.VAPID_SUBJECT || vars.VAPID_SUBJECT.includes('example.com')) problems.push('a real VAPID_SUBJECT');
  if (!/^[a-f0-9]{32}$/i.test(namespace?.id ?? '')) problems.push('a provisioned SUBSCRIPTIONS KV namespace ID');
  if (!producer?.queue || !consumer?.dead_letter_queue) problems.push('provisioned PUSH_QUEUE and dead-letter queue bindings');
  if (problems.length) throw new Error('Cloudflare Worker configuration is incomplete: ' + problems.join(', ') + '. Run n0ct pwa push setup again before deploying.');
  return true;
}
function generateVapidPair() {
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const publicJwk = pair.publicKey.export({ format: 'jwk' });
  const privateJwk = pair.privateKey.export({ format: 'jwk' });
  if (!publicJwk.x || !publicJwk.y || !privateJwk.d) {
    throw new Error('Node could not export the generated VAPID key pair.');
  }
  const publicKey = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(publicJwk.x, 'base64url'),
    Buffer.from(publicJwk.y, 'base64url'),
  ]).toString('base64url');
  return { publicKey, privateKey: privateJwk.d };
}

async function configureGitHubWebhook(repository, workerUrl, secret, directory) {
  try {
    await run('gh', ['auth', 'status'], directory);
    const body = JSON.stringify({
      name: 'web',
      active: true,
      events: ['workflow_run'],
      config: {
        url: workerUrl + '/webhook',
        content_type: 'json',
        secret,
        insecure_ssl: '0',
      },
    });
    const listed = await run('gh', ['api', 'repos/' + repository + '/hooks', '--paginate'], directory, '');
    const hooks = JSON.parse(listed.stdout || '[]');
    const existing = Array.isArray(hooks)
      ? hooks.find((hook) => hook.config?.url === workerUrl + '/webhook')
      : undefined;
    const endpoint = 'repos/' + repository + '/hooks' + (existing ? '/' + existing.id : '');
    await run('gh', ['api', '--method', existing ? 'PATCH' : 'POST', endpoint, '--input', '-'], directory, body);
    return true;
  } catch (error) {
    console.warn('\nGitHub CLI could not create the webhook automatically: ' + error.message);
    return false;
  }
}

export async function setupPwaPush({ directory = '.' } = {}) {
  const projectDirectory = resolve(directory);
  const configPath = join(projectDirectory, 'n0ct.config.mjs');
  if (!existsSync(configPath) || !existsSync(join(projectDirectory, 'package.json'))) {
    throw new Error('Run this command from an initialized N0ctane project containing n0ct.config.mjs and package.json.');
  }

  const workerDirectory = join(projectDirectory, 'cloudflare', 'pwa-push');
  await mkdir(dirname(workerDirectory), { recursive: true });
  if (!existsSync(workerDirectory)) {
    await cp(templateRoot, workerDirectory, { recursive: true });
    console.log('Created Cloudflare Worker project at cloudflare/pwa-push.');
  } else {
    console.log('Using existing cloudflare/pwa-push project.');
  }

  const workflowTemplate = join(packageRoot, 'templates', 'pwa-push-workflow.yml');
  const workflowPath = join(projectDirectory, '.github', 'workflows', 'n0ct-pwa-push.yml');
  if (!existsSync(workflowPath)) {
    await mkdir(dirname(workflowPath), { recursive: true });
    await cp(workflowTemplate, workflowPath);
    console.log('Created .github/workflows/n0ct-pwa-push.yml for automatic Worker deployments.');
  }

  const defaults = await detectPwaPushDefaults(projectDirectory);
  const existingConfigPath = join(workerDirectory, 'wrangler.jsonc');
  const existingConfig = await readJson(existingConfigPath);

  console.log('\nDetected project defaults. Press Enter to accept a value or type a replacement.');
  const siteUrlInput = await ask(
    'Published site URL, including its Astro base path',
    defaults.siteUrl || 'https://docs.example.com/',
  );
  const repository = await ask(
    'GitHub repository (owner/name)',
    defaults.repository || 'owner/repository',
  );
  const workflow = await ask('Deployment workflow path', defaults.workflow);
  const branch = await ask('Deployment branch', defaults.branch);
  const workerName = (await ask(
    'Cloudflare Worker name',
    getDefaultWorkerName(defaults.projectName, existingConfig),
  )).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  const subject = await ask(
    'VAPID contact (mailto: or https: URL)',
    defaults.subject || 'mailto:you@example.com',
  );

  let siteUrl;
  try {
    siteUrl = new URL(siteUrlInput);
    if (siteUrl.protocol !== 'https:' && !(siteUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(siteUrl.hostname))) {
      throw new Error();
    }
  } catch {
    throw new Error('The published site URL must be a valid HTTPS URL (localhost is allowed for development).');
  }
  if (siteUrl.hostname.endsWith('example.com') || siteUrl.search || siteUrl.hash) {
    throw new Error('Enter your real published site URL without query strings or fragments.');
  }
  if (!/^[^/\s]+\/[^/\s]+$/.test(repository) || repository === 'owner/repository') {
    throw new Error('Enter a real GitHub repository in owner/name format.');
  }
  if (!workflow.startsWith('.github/workflows/') || !workflow.endsWith('.yml') && !workflow.endsWith('.yaml')) {
    throw new Error('Use a workflow path such as .github/workflows/docs.yml.');
  }
  if (!existsSync(join(projectDirectory, workflow))) throw new Error('Deployment workflow does not exist: ' + workflow);
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) throw new Error('Deployment branch contains unsupported characters.');
  if (!subject.startsWith('mailto:') && !subject.startsWith('https://') || subject.includes('example.com')) {
    throw new Error('VAPID contact must be a real mailto: or https: URL.');
  }
  if (!workerName) throw new Error('Worker name must contain at least one letter or number.');

  const workflowSource = await readFile(workflowPath, 'utf8');
  await writeFile(workflowPath, workflowSource.replace(/branches:\s*\[[^\]]+\]/, 'branches: [' + branch + ']'), 'utf8');

  console.log('\nInstalling Worker dependencies...');
  await run('npm', ['install', '--no-audit', '--no-fund'], workerDirectory);

  console.log('\nChecking Cloudflare authentication...');
  try {
    await run('npx', ['wrangler', 'whoami'], workerDirectory);
  } catch {
    console.log('Starting Cloudflare login...');
    await run('npx', ['wrangler', 'login'], workerDirectory);
    await run('npx', ['wrangler', 'whoami'], workerDirectory);
  }

  let namespaceId = existingConfig?.kv_namespaces?.find((entry) => entry.binding === 'SUBSCRIPTIONS')?.id;
  let publicKey = existingConfig?.vars?.VAPID_PUBLIC_KEY;
  let privateKey;

  if (!namespaceId || namespaceId === 'REPLACE_WITH_KV_NAMESPACE_ID') {
    const subscriptionsNamespaceName = getSubscriptionsNamespaceName(defaults.projectName);
    console.log('\nCreating the Cloudflare KV namespace "' + subscriptionsNamespaceName + '"...');
    const namespaceResult = await run(
      'npx',
      ['wrangler', 'kv', 'namespace', 'create', subscriptionsNamespaceName],
      workerDirectory,
      '',
    );
    namespaceId = parseKvNamespaceId(namespaceResult.stdout + '\n' + namespaceResult.stderr);
    if (!namespaceId) throw new Error('Could not read the KV namespace ID from Wrangler output: ' + namespaceResult.stdout + namespaceResult.stderr);
  }

  const queueName = existingConfig?.queues?.producers?.find((entry) => entry.binding === 'PUSH_QUEUE')?.queue
    || workerName + '-deliveries';
  const deadLetterQueue = existingConfig?.queues?.consumers?.find((entry) => entry.dead_letter_queue)?.dead_letter_queue
    || workerName + '-dead-letter';

  // Save project metadata and the real KV ID immediately. The public key may
  // still be empty until the deployed secret inventory is checked below; the
  // final validated config is written again before deployment.
  const initialConfig = buildWorkerConfig({
    workerName,
    siteUrl: siteUrl.href,
    repository,
    workflow,
    branch,
    subject,
    publicKey: publicKey || '',
    namespaceId,
    queueName,
    deadLetterQueue,
  });
  await writeFile(existingConfigPath, JSON.stringify(initialConfig, null, 2) + '\n', 'utf8');
  console.log('Saved detected project settings and the provisioned KV namespace.');

  // A public key in wrangler.jsonc does not prove that its matching private
  // key is present in the deployed Worker. Inspect secret names before deciding
  // whether the existing VAPID pair can be reused.
  let existingSecretNames = [];
  try {
    const secretList = await run(
      'npx',
      ['wrangler', 'secret', 'list', '--name', workerName, '--format', 'json'],
      workerDirectory,
      '',
    );
    const parsedSecrets = JSON.parse(secretList.stdout);
    if (!Array.isArray(parsedSecrets)) throw new Error('Wrangler returned an unexpected secret-list response.');
    existingSecretNames = parsedSecrets
      .filter((secret) => secret && typeof secret.name === 'string')
      .map((secret) => secret.name);
  } catch (error) {
    if (/not found|does not exist|not yet been deployed|10007/i.test(error.message)) {
      console.log('No deployed Worker secrets were found; a fresh VAPID pair will be generated.');
    } else {
      throw new Error('Could not inspect existing Worker secrets safely. Refusing to guess whether the VAPID private key exists. ' + error.message);
    }
  }

  if (!publicKey || !existingSecretNames.includes('VAPID_PRIVATE_KEY')) {
    console.log('Generating a new VAPID key pair because the matching private key is not configured in Cloudflare.');
    const vapid = generateVapidPair();
    publicKey = vapid.publicKey;
    privateKey = vapid.privateKey;
  }
  const webhookSecret = randomBytes(32).toString('base64url');
  const config = buildWorkerConfig({
    workerName,
    siteUrl: siteUrl.href,
    repository,
    workflow,
    branch,
    subject,
    publicKey,
    namespaceId,
    queueName,
    deadLetterQueue,
  });

  // Persist the real project values and provisioned KV ID before creating
  // queues or uploading secrets. If a later Cloudflare operation is interrupted,
  // the repository must never be left with the template's stale defaults.
  validateWorkerConfig(config);
  await writeFile(existingConfigPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  const persistedConfig = await readJson(existingConfigPath);
  validateWorkerConfig(persistedConfig);
  for (const [key, expected] of Object.entries({
    SITE_URL: config.vars.SITE_URL,
    GITHUB_REPOSITORY: repository,
    DEPLOY_WORKFLOW: workflow,
    DEPLOY_BRANCH: branch,
    VAPID_PUBLIC_KEY: publicKey,
  })) {
    if (persistedConfig.vars?.[key] !== expected) {
      throw new Error('Failed to persist ' + key + ' to cloudflare/pwa-push/wrangler.jsonc.');
    }
  }
  console.log('Saved project-specific Wrangler configuration to cloudflare/pwa-push/wrangler.jsonc.');

  console.log('\nEnsuring Cloudflare delivery queues exist...');
  for (const queue of [queueName, deadLetterQueue]) {
    try {
      await run('npx', ['wrangler', 'queues', 'create', queue], workerDirectory, '');
    } catch (error) {
      if (!/already exists|already been created/i.test(error.message)) throw error;
      console.log('Queue already exists: ' + queue);
    }
  }

  console.log('Storing Worker secrets...');
  await run('npx', ['wrangler', 'secret', 'put', 'WEBHOOK_SECRET'], workerDirectory, webhookSecret + '\n');
  if (privateKey) await run('npx', ['wrangler', 'secret', 'put', 'VAPID_PRIVATE_KEY'], workerDirectory, privateKey + '\n');

  console.log('\nValidating the saved Worker configuration...');
  validateWorkerConfig(await readJson(existingConfigPath));
  console.log('\nDeploying Cloudflare Worker...');
  const deployment = await run('npx', ['wrangler', 'deploy'], workerDirectory, '');
  const deploymentOutput = deployment.stdout + '\n' + deployment.stderr;
  const workerUrl = /https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/i.exec(deploymentOutput)?.[0];
  if (!workerUrl) {
    console.log(deploymentOutput);
    throw new Error('Worker deployed, but its workers.dev URL could not be detected. Add the URL to integrations.pwa.notifications.push.endpoint manually.');
  }

  const currentConfig = await readFile(configPath, 'utf8');
  await writeFile(configPath, setPwaPushEndpoint(currentConfig, workerUrl), 'utf8');
  console.log('Configured integrations.pwa.notifications.push.endpoint in n0ct.config.mjs.');

  const webhookCreated = await configureGitHubWebhook(repository, workerUrl, webhookSecret, projectDirectory);
  console.log('\nCloudflare Web Push is deployed: ' + workerUrl);
  if (webhookCreated) {
    console.log('GitHub deployment webhook registered successfully for ' + repository + '.');
  } else {
    console.log('Add a GitHub repository webhook with these settings:');
    console.log('  Payload URL: ' + workerUrl + '/webhook');
    console.log('  Content type: application/json');
    console.log('  Secret: ' + webhookSecret);
    console.log('  Event: Workflow runs only');
  }
  console.log('\nCommit the updated n0ct.config.mjs and redeploy your documentation site.');
  console.log('The Worker sends notifications after the configured deployment workflow succeeds; it does not poll.');
}
