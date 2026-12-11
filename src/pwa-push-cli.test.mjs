import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectPwaPushDefaults, getDefaultWorkerName } from '../bin/pwa-push.mjs';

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
});
