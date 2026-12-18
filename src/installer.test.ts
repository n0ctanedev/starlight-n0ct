import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repositoryRoot = resolve(fileURLToPath(new URL('../', import.meta.url)));
const installerPath = join(repositoryRoot, 'bin', 'n0ct.mjs');

describe('project installer', () => {
  let workingDirectory = '';

  beforeEach(async () => {
    workingDirectory = await mkdtemp(join(tmpdir(), 'starlight-n0ct-installer-'));
  });

  afterEach(async () => {
    await rm(workingDirectory, { recursive: true, force: true });
  });

  async function scaffold(template: 'starter' | 'blog') {
    const target = join(workingDirectory, template);
    const result = spawnSync(
      process.execPath,
      [installerPath, 'init', target, '--yes', '--no-install', '--template', template],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );

    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.error).toBeUndefined();
    expect(await readFile(join(target, '.gitignore'), 'utf8')).toContain('node_modules/');

    const configUrl = pathToFileURL(join(target, 'n0ct.config.mjs'));
    const configModule = await import(configUrl.href + '?template=' + template);
    const project = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'));
    const homepage = await readFile(join(target, 'src/content/docs/index.mdx'), 'utf8');

    return { target, config: configModule.default, project, homepage, output: result.stdout };
  }

  function expectBalancedThemes(themes: Record<string, any>) {
    const expected = [
      ['evergreen', 'Evergreen', '#A9C89B', '#16221B', '#0E1511', '#111A15', '#F4F7EF'],
      ['ember', 'Ember', '#E6A18B', '#231A1B', '#141011', '#1B1315', '#FFF6F1'],
      ['saffron', 'Saffron', '#E2C27A', '#231F16', '#14130C', '#1B1810', '#FCF8ED'],
      ['blush', 'Blush', '#DDA7C4', '#221A21', '#141015', '#1B141B', '#FCF5F8'],
    ] as const;

    for (const [id, label, primary, darkSurface, darkBackground, darkCode, lightCode] of expected) {
      expect(themes[id]?.label).toBe(label);
      expect(themes[id]?.colors.dark.palette.primary).toBe(primary);
      expect(themes[id]?.colors.dark.palette.surface).toBe(darkSurface);
      expect(themes[id]?.colors.dark.palette.background).toBe(darkBackground);
      expect(themes[id]?.colors.dark.codePalette.background).toBe(darkCode);
      expect(themes[id]?.colors.light.codePalette.background).toBe(lightCode);
    }
    expect(themes).not.toHaveProperty('dracula');
  }

  it('scaffolds a documentation-only starter with Blog disabled', async () => {
    const result = await scaffold('starter');

    expect(result.config.title).toBe('Starter');
    expect(result.config.favicon).toBe('/favicons/n0ctane.svg');
    expect(result.config.theme.defaultTheme).toBe('n0ctane');
    expect(result.config.theme.themes.n0ctane.label).toBe('N0ctane');
    expectBalancedThemes(result.config.theme.themes);
    expect(result.config.integrations.blog).toBe(false);
    expect(result.config.integrations.quiz).toEqual({});
    expect(result.config.integrations.codeblocks).toEqual({});
    expect(result.config.integrations.katex).toEqual({});
    expect(result.config.integrations.mermaid).toEqual({});
    expect(result.project.dependencies['starlight-quiz']).toBeTruthy();
    expect(result.project.dependencies['starlight-codeblocks']).toBeTruthy();
    expect(result.project.dependencies['katex']).toBeTruthy();
    expect(result.project.dependencies['rehype-katex']).toBeTruthy();
    expect(result.project.dependencies['remark-math']).toBeTruthy();
    expect(result.project.dependencies['astro-mermaid']).toBeTruthy();
    expect(result.project.dependencies['mermaid']).toBeTruthy();
    expect(result.project.overrides.katex).toBe('^0.19.1');
    expect(result.project.resolutions.katex).toBe('^0.19.1');
    expect(result.project.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');
    expect(result.homepage).toContain('Starter');
    expect(result.output).toContain('Template: starter');

    await expect(readdir(join(result.target, 'src/content/docs/guides'))).resolves.toContain('configuration.mdx');
    await expect(readdir(join(result.target, 'src/content/docs/blog'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('scaffolds the Blog + Documentation template with a working team author', async () => {
    const result = await scaffold('blog');
    const blog = result.config.integrations.blog;

    expect(result.config.favicon).toBe('/favicons/n0ctane.svg');
    expect(result.config.theme.themes.n0ctane.label).toBe('N0ctane');
    expectBalancedThemes(result.config.theme.themes);
    expect(result.config.sidebar.topicOptions.exclude).toContain('/blog');
    expect(typeof blog).toBe('object');
    expect(blog.navigation).toBe('header-start');
    expect(blog.metrics).toEqual({ readingTime: true, words: 'rounded' });
    expect(blog.authors.team.name).toBe('Blog');
    expect(blog.authors.team.url).toBe('https://example.com');
    expect(result.project.dependencies['starlight-blog']).toBeTruthy();
    expect(result.homepage).toContain('Blog');

    const samplePost = await readFile(join(result.target, 'src/content/docs/blog/first-post.mdx'), 'utf8');
    expect(samplePost).toContain('authors: [team]');
    expect(samplePost).toContain('Welcome to the publication');
    expect(result.output).toContain('Template: blog');
  });

  it('adds Page tags through the public CLI and upgrades an existing 1.5.x project', async () => {
    const { target } = await scaffold('starter');

    const packagePath = join(target, 'package.json');
    const project = JSON.parse(await readFile(packagePath, 'utf8'));
    project.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.5.3';
    await writeFile(packagePath, JSON.stringify(project, null, 2) + '\n');

    const contentPath = join(target, 'src/content.config.ts');
    let contentConfig = await readFile(contentPath, 'utf8');
    contentConfig = contentConfig
      .replace("import { n0ctTagsSchema } from '@n0ctanedev/starlight-n0ct';\n", '')
      .replace('.merge(n0ctTagsSchema)', '');
    await writeFile(contentPath, contentConfig, 'utf8');

    const result = spawnSync(
      process.execPath,
      [installerPath, 'add', 'tags', target, '--no-install'],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );

    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toContain('Enabled tags');

    const configUrl = pathToFileURL(join(target, 'n0ct.config.mjs'));
    const configModule = await import(configUrl.href + '?after-add-tags');
    expect(configModule.default.integrations.tags).toEqual({});

    const updatedProject = JSON.parse(await readFile(packagePath, 'utf8'));
    expect(updatedProject.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');

    // A project already on 1.6.0 should also receive the 2.2.0 release.
    updatedProject.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.6.0';
    await writeFile(packagePath, JSON.stringify(updatedProject, null, 2) + '\n');
    const patchUpgrade = spawnSync(
      process.execPath,
      [installerPath, 'add', 'tags', target, '--no-install'],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );
    expect(patchUpgrade.status, patchUpgrade.stderr || patchUpgrade.stdout).toBe(0);
    const patchProject = JSON.parse(await readFile(packagePath, 'utf8'));
    expect(patchProject.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');

    // A project already on 1.6.1 should also receive the 2.2.0 release.
    patchProject.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.6.1';
    await writeFile(packagePath, JSON.stringify(patchProject, null, 2) + '\n');
    const latestPatchUpgrade = spawnSync(
      process.execPath,
      [installerPath, 'add', 'tags', target, '--no-install'],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );
    expect(latestPatchUpgrade.status, latestPatchUpgrade.stderr || latestPatchUpgrade.stdout).toBe(0);
    const latestPatchProject = JSON.parse(await readFile(packagePath, 'utf8'));
    expect(latestPatchProject.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');

    // A project already on 1.6.2 should receive the new 2.2.0 release.
    latestPatchProject.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.6.2';
    await writeFile(packagePath, JSON.stringify(latestPatchProject, null, 2) + '\n');
    const currentPatchUpgrade = spawnSync(
      process.execPath,
      [installerPath, 'add', 'tags', target, '--no-install'],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );
    expect(currentPatchUpgrade.status, currentPatchUpgrade.stderr || currentPatchUpgrade.stdout).toBe(0);
    const currentPatchProject = JSON.parse(await readFile(packagePath, 'utf8'));
    expect(currentPatchProject.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');

    for (const previousVersion of ['1.6.4', '1.6.5', '1.7.1', '1.8.0', '1.9.0']) {
      currentPatchProject.dependencies['@n0ctanedev/starlight-n0ct'] = '^' + previousVersion;
      await writeFile(packagePath, JSON.stringify(currentPatchProject, null, 2) + '\n');
      const latestProjectUpgrade = spawnSync(
        process.execPath,
        [installerPath, 'add', 'tags', target, '--no-install'],
        { cwd: repositoryRoot, encoding: 'utf8' },
      );
      expect(latestProjectUpgrade.status, latestProjectUpgrade.stderr || latestProjectUpgrade.stdout).toBe(0);
      const latestProject = JSON.parse(await readFile(packagePath, 'utf8'));
      expect(latestProject.dependencies['@n0ctanedev/starlight-n0ct']).toBe('^2.2.0');
      currentPatchProject.dependencies['@n0ctanedev/starlight-n0ct'] = latestProject.dependencies['@n0ctanedev/starlight-n0ct'];
    }

    const updatedContentConfig = await readFile(contentPath, 'utf8');
    expect(updatedContentConfig).toContain("import { n0ctTagsSchema } from '@n0ctanedev/starlight-n0ct';");
    expect(updatedContentConfig).toContain('.merge(n0ctTagsSchema)');
  });

});
