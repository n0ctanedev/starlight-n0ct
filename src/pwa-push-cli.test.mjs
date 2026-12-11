import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildWorkerConfig, detectPwaPushDefaults, getDefaultWorkerName, getSubscriptionsNamespaceName, parseKvNamespaceId, validateWorkerConfig } from '../bin/pwa-push.mjs';

const directories = [];

async function createProject() {
  const directory = await mkdtemp(join(tmpdir(), 'n0ct-pwa-push-defaults-'));
  directories.push(directory);
  await mkdir(join(directory, '.github', 'workflows'), { recursive: true });
  await writeFile(join(directory, 'package.json'), JSON.stringify({
    name: '@acme/docs-portal',
    author: { name: 'Documentation Team', email: 'webmaster@acme.dev' },
    repository: { type: 'git', url: 'git+https://github.com/acme/docs-portal.git' },
  }));
  await writeFile(join(directory, 'n0ct.config.mjs'), "export default { title: 'Acme Docs' };\n");
  return directory;
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('PWA push CLI project defaults', () => {
  it('detects the published URL including Astro base, repository, workflow, and contact', async () => {
    const directory = await createProject();
    await writeFile(join(directory, 'astro.config.mjs'), [
      "export default {",
      "  site: 'https://docs.acme.dev',",
      "  base: '/handbook',",
      "};",
      '',
    ].join('\n'));
    await writeFile(join(directory, '.github', 'workflows', 'publish-site.yaml'), [
      'name: Publish site',
      'on: push',
      'jobs:',
      '  deploy:',
      '    steps:',
      '      - uses: actions/upload-pages-artifact@v3',
      '      - uses: actions/deploy-pages@v4',
      '',
    ].join('\n'));
    await writeFile(join(directory, '.github', 'workflows', 'n0ct-pwa-push.yml'), [
      'name: Deploy Worker',
      'on: push',
      'jobs:',
      '  deploy:',
      '    steps:',
      '      - run: npx wrangler deploy',
      '',
    ].join('\n'));

    const defaults = await detectPwaPushDefaults(directory);

    expect(defaults).toEqual({
      projectName: 'docs-portal',
      siteUrl: 'https://docs.acme.dev/handbook/',
      repository: 'acme/docs-portal',
      workflow: '.github/workflows/publish-site.yaml',
      branch: 'main',
      subject: 'mailto:webmaster@acme.dev',
    });
  });

  it('infers the repository from a GitHub Pages URL when package metadata has no repository', async () => {
    const directory = await createProject();
    const packageJson = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
    delete packageJson.repository;
    packageJson.author = 'Acme Team';
    await writeFile(join(directory, 'package.json'), JSON.stringify(packageJson));
    await writeFile(join(directory, 'astro.config.mjs'), "export default { site: 'https://acme.github.io', base: '/docs-site' };\n");

    const defaults = await detectPwaPushDefaults(directory);

    expect(defaults.siteUrl).toBe('https://acme.github.io/docs-site/');
    expect(defaults.repository).toBe('acme/docs-site');
    expect(defaults.subject).toBe('');
  });

  it('derives a Worker name from the normalized project name for a fresh scaffold', () => {
    expect(getDefaultWorkerName('My Docs Portal', {
      name: 'n0ctane-pwa-push',
      vars: {
        SITE_URL: 'https://docs.example.com/',
        GITHUB_REPOSITORY: 'owner/repository',
      },
      kv_namespaces: [{ id: 'REPLACE_WITH_KV_NAMESPACE_ID' }],
    })).toBe('my-docs-portal-push');
  });

  it('preserves an existing non-template Worker name as the prompt default', () => {
    expect(getDefaultWorkerName('docs-portal', {
      name: 'acme-docs-push',
      vars: {
        SITE_URL: 'https://docs.acme.dev/',
        GITHUB_REPOSITORY: 'acme/docs-portal',
      },
      kv_namespaces: [{ id: '0123456789abcdef0123456789abcdef' }],
    })).toBe('acme-docs-push');
  });

  it('creates project-scoped KV namespace names for distinct projects', () => {
    expect(getSubscriptionsNamespaceName('@acme/Docs Portal')).toBe('docs-portal-SUBSCRIPTIONS');
    expect(getSubscriptionsNamespaceName('Memory N0tes')).toBe('memory-n0tes-SUBSCRIPTIONS');
  });

  it('parses the KV ID from Wrangler human-readable output without a colon', () => {
    expect(parseKvNamespaceId('✨ Success! Created namespace docs-portal-SUBSCRIPTIONS with ID "0123456789abcdef0123456789abcdef"'))
      .toBe('0123456789abcdef0123456789abcdef');
  });

  it('parses a KV ID from Wrangler JSON output', () => {
    expect(parseKvNamespaceId('Created namespace:\\n{"id":"0123456789abcdef0123456789abcdef"}'))
      .toBe('0123456789abcdef0123456789abcdef');
  });

  it('rejects output that does not contain a valid KV namespace ID', () => {
    expect(parseKvNamespaceId('Created namespace with ID "not-an-id"')).toBe('');
  });

  it('writes every detected project value into a deployable Wrangler configuration', () => {
    const config = buildWorkerConfig({
      workerName: 'memory-n0tes-push',
      siteUrl: 'https://n0ctanedev.github.io/memory-n0tes/',
      repository: 'n0ctanedev/memory-n0tes',
      workflow: '.github/workflows/deploy.yml',
      branch: 'main',
      subject: 'mailto:n0ctaneDev@gmail.com',
      publicKey: 'B'.repeat(87),
      namespaceId: '0123456789abcdef0123456789abcdef',
      queueName: 'memory-n0tes-push-deliveries',
      deadLetterQueue: 'memory-n0tes-push-dead-letter',
      compatibilityDate: '2026-12-11',
    });

    expect(config.vars).toEqual({
      SITE_URL: 'https://n0ctanedev.github.io/memory-n0tes/',
      GITHUB_REPOSITORY: 'n0ctanedev/memory-n0tes',
      DEPLOY_WORKFLOW: '.github/workflows/deploy.yml',
      DEPLOY_BRANCH: 'main',
      VAPID_PUBLIC_KEY: 'B'.repeat(87),
      VAPID_SUBJECT: 'mailto:n0ctaneDev@gmail.com',
    });
    expect(config.kv_namespaces[0].id).toBe('0123456789abcdef0123456789abcdef');
    expect(config.kv_namespaces[0].binding).toBe('SUBSCRIPTIONS');
    expect(validateWorkerConfig(config)).toBe(true);
  });

  it('rejects stale template values before Wrangler deployment', () => {
    const templateConfig = {
      name: 'n0ctane-pwa-push',
      vars: {
        SITE_URL: 'https://docs.example.com/',
        GITHUB_REPOSITORY: 'owner/repository',
        DEPLOY_WORKFLOW: '.github/workflows/docs.yml',
        DEPLOY_BRANCH: 'main',
        VAPID_PUBLIC_KEY: '',
        VAPID_SUBJECT: 'mailto:admin@example.com',
      },
      kv_namespaces: [{ binding: 'SUBSCRIPTIONS', id: 'REPLACE_WITH_KV_NAMESPACE_ID' }],
      queues: { producers: [], consumers: [] },
    };

    expect(() => validateWorkerConfig(templateConfig)).toThrow(/configuration is incomplete/);
    expect(() => validateWorkerConfig(templateConfig)).toThrow(/SUBSCRIPTIONS KV namespace ID/);
  });

});
