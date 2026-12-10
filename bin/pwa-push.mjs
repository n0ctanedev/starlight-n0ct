import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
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
    const child = spawn(command, args, {
      cwd,
      stdio: input === undefined ? 'inherit' : ['pipe', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    let stdout = '';
    let stderr = '';
    if (input !== undefined) {
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      child.stdin.end(input);
    }
    child.once('error', (error) => rejectPromise(new Error('Could not start ' + command + ': ' + error.message)));
    child.once('close', (code) => {
      if (code === 0) resolvePromise({ stdout, stderr });
      else rejectPromise(new Error(command + ' exited with code ' + (code ?? 'unknown') + '.\n' + stderr + '\n' + stdout));
    });
  });
}

async function detectRepository(directory) {
  try {
    const { stdout } = await run('git', ['remote', 'get-url', 'origin'], directory, '');
    const match = /github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(stdout.trim());
    return match?.[1] || '';
  } catch {
    return '';
  }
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

  const repositoryDefault = await detectRepository(projectDirectory);
  const siteUrlInput = await ask('Published site URL, including its Astro base path', 'https://docs.example.com/');
  const repository = await ask('GitHub repository (owner/name)', repositoryDefault || 'owner/repository');
  const workflow = await ask('Deployment workflow path', '.github/workflows/docs.yml');
  const branch = await ask('Deployment branch', 'main');
  const workerName = (await ask('Cloudflare Worker name', 'n0ctane-pwa-push'))
    .trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');
  const subject = await ask('VAPID contact (mailto: or https: URL)', 'mailto:you@example.com');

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

  const existingConfigPath = join(workerDirectory, 'wrangler.jsonc');
  let existingConfig;
  try { existingConfig = JSON.parse(await readFile(existingConfigPath, 'utf8')); } catch {}
  let namespaceId = existingConfig?.kv_namespaces?.find((entry) => entry.binding === 'SUBSCRIPTIONS')?.id;
  let publicKey = existingConfig?.vars?.VAPID_PUBLIC_KEY;
  let privateKey;

  if (!namespaceId || namespaceId === 'REPLACE_WITH_KV_NAMESPACE_ID') {
    console.log('\nCreating the Cloudflare KV namespace...');
    const namespaceResult = await run('npx', ['wrangler', 'kv', 'namespace', 'create', 'SUBSCRIPTIONS'], workerDirectory, '');
    let namespace;
    try {
      const jsonStart = namespaceResult.stdout.indexOf('{');
      namespace = JSON.parse(namespaceResult.stdout.slice(jsonStart));
    } catch {
      const id = /id\s*[=:]\s*["']?([a-f0-9]{32})/i.exec(namespaceResult.stdout + '\n' + namespaceResult.stderr)?.[1];
      namespace = id ? { id } : undefined;
    }
    namespaceId = namespace?.id || namespace?.kv_namespaces?.[0]?.id;
    if (!namespaceId) throw new Error('Could not read the KV namespace ID from Wrangler output: ' + namespaceResult.stdout + namespaceResult.stderr);
  }

  // A public key in wrangler.jsonc does not prove that its matching private
  // key is present in the deployed Worker. Inspect secret names before deciding
  // whether the existing VAPID pair can be reused.
  const configuredWorkerName = existingConfig?.name || workerName;
  let existingSecretNames = [];
  try {
    const secretList = await run(
      'npx',
      ['wrangler', 'secret', 'list', '--name', configuredWorkerName, '--format', 'json'],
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
  const queueName = existingConfig?.queues?.producers?.find((entry) => entry.binding === 'PUSH_QUEUE')?.queue
    || 'n0ctane-pwa-push-deliveries';
  if (!existingConfig?.queues?.producers?.some((entry) => entry.binding === 'PUSH_QUEUE')) {
    console.log('Creating the Cloudflare Queue for reliable push fan-out...');
    try {
      await run('npx', ['wrangler', 'queues', 'create', queueName], workerDirectory, '');
      await run('npx', ['wrangler', 'queues', 'create', 'n0ctane-pwa-push-dead-letter'], workerDirectory, '');
    } catch (error) {
      if (!/already exists|already been created/i.test(error.message)) throw error;
    }
  }

  const webhookSecret = randomBytes(32).toString('base64url');
  const config = {
    $schema: 'node_modules/wrangler/config-schema.json',
    name: existingConfig?.name || workerName,
    main: 'src/index.ts',
    compatibility_date: new Date().toISOString().slice(0, 10),
    vars: {
      SITE_URL: siteUrl.href.endsWith('/') ? siteUrl.href : siteUrl.href + '/',
      GITHUB_REPOSITORY: repository,
      DEPLOY_WORKFLOW: workflow,
      DEPLOY_BRANCH: branch,
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_SUBJECT: subject,
    },
    kv_namespaces: [{ binding: 'SUBSCRIPTIONS', id: namespaceId }],
    queues: {
      producers: [{ binding: 'PUSH_QUEUE', queue: queueName }],
      consumers: [{
        queue: queueName,
        max_batch_size: 20,
        max_batch_timeout: 1,
        max_retries: 5,
        dead_letter_queue: 'n0ctane-pwa-push-dead-letter',
      }],
    },
  };
  await writeFile(existingConfigPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  console.log('Storing Worker secrets...');
  await run('npx', ['wrangler', 'secret', 'put', 'WEBHOOK_SECRET'], workerDirectory, webhookSecret + '\n');
  if (privateKey) await run('npx', ['wrangler', 'secret', 'put', 'VAPID_PRIVATE_KEY'], workerDirectory, privateKey + '\n');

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
