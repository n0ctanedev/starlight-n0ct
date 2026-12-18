import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(packageRoot, 'bin', 'n0ct.mjs');
const tempRoot = await mkdtemp(join(packageRoot, '.n0ct-template-smoke-'));

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + result.status);
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function scaffold(name, template, extraArgs = []) {
  const directory = join(tempRoot, name);
  run(process.execPath, [
    cli, 'init', directory, '--yes', '--no-install', '--template', template, ...extraArgs,
  ], packageRoot);

  assert.equal(await exists(join(directory, '.gitignore')), true, `${name} template must include .gitignore`);
  const ignore = await readFile(join(directory, '.gitignore'), 'utf8');
  assert.match(ignore, /node_modules/);
  const configPath = join(directory, 'n0ct.config.mjs');
  const config = await readFile(configPath, 'utf8');
  assert.match(config, /(^|\n)\s*title:/);
  assert.doesNotMatch(config, /"title"\s*:/);
  assert.match(config, /defaultTheme:\s*["']n0ctane["']/);
  assert.doesNotMatch(config, /dracula:\s*\{/i);
  for (const theme of ['evergreen', 'ember', 'saffron', 'blush']) {
    assert.match(config, new RegExp(theme + ':\\s*\\{'), 'expected ' + theme + ' palette in generated config');
  }
  assert.match(config, /\/favicons\/n0ctane\.svg/);
  assert.match(config, /icon:\s*['\"]lucide:book-open['\"]/);
  assert.match(config, /footer:\s*\{[\s\S]*?Built with Starlight-N0ct/);
  assert.doesNotMatch(config, /dropdownIcon/);
  assert.equal((await exists(join(directory, 'public', 'favicons', 'n0ctane.svg'))), true);
  assert.equal((await exists(join(directory, 'public', 'favicons', 'dracula.svg'))), false);
  assert.equal((await exists(join(directory, 'public', 'logos', 'n0ctane-dark.svg'))), true);
  assert.equal((await exists(join(directory, 'public', 'logos', 'n0ctane-light.svg'))), false);
  assert.equal((await exists(join(directory, 'src', 'assets', 'n0ctane-light.svg'))), false);
  assert.match(config, /dark: ['"]\/logos\/n0ctane-dark\.svg['"],\s*light: ['"]\/logos\/n0ctane-dark\.svg['"]/);
  assert.match(config, /dark: ['"]\.\/src\/assets\/n0ctane-dark\.svg['"],\s*light: ['"]\.\/src\/assets\/n0ctane-dark\.svg['"]/);
  run(process.execPath, ['--check', configPath], packageRoot);
  return directory;
}

async function attachLocalPackage(projectDirectory) {
  const path = join(projectDirectory, 'package.json');
  const pkg = JSON.parse(await readFile(path, 'utf8'));
  pkg.dependencies['@n0ctanedev/starlight-n0ct'] = 'file:' + relative(projectDirectory, packageRoot);
  await writeFile(path, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

async function installAndBuild(projectDirectory) {
  await attachLocalPackage(projectDirectory);
  run('npm', ['install', '--no-audit', '--no-fund'], projectDirectory);
  run('npm', ['run', 'build'], projectDirectory);
}

try {
  assert.equal(await exists(join(packageRoot, 'dist', 'components', 'ThemeSvg.astro')), true);

  // Demo topic index pages must be visible as Overview and associated with their topic.
  for (const topic of ['components', 'guides', 'showcase', 'reference', 'integrations']) {
    const overviewPath = join(packageRoot, 'docs', 'src', 'content', 'docs', topic, 'index.mdx');
    const overview = await readFile(overviewPath, 'utf8');
    assert.ok(overview.includes('sidebar:\n  label: Overview'), topic + ' index must be labelled Overview');
    assert.ok(overview.includes('topic: ' + topic), topic + ' index must declare its topic ID');
  }

  for (const templateName of ['starter', 'blog']) {
    const templateConfig = await readFile(join(packageRoot, 'templates', templateName, 'n0ct.config.mjs'), 'utf8');
    assert.match(templateConfig, /footer:\s*\{/);
    assert.match(templateConfig, /Built with Starlight-N0ct/);
    assert.match(templateConfig, /icon:\s*['"]lucide:book-open['"]/);
    assert.doesNotMatch(templateConfig, /dropdownIcon/);
  }

  const starter = await scaffold('starter', 'starter');
  const blog = await scaffold('blog', 'blog', ['--blog-path', 'journal/releases']);
  const reverseOrder = await scaffold('reverse-order', 'starter');
  const legacy = await scaffold('legacy-upgrade', 'starter');

  const blogConfig = await readFile(join(blog, 'n0ct.config.mjs'), 'utf8');
  assert.match(blogConfig, /prefix:\s*["']journal\/releases["']/);
  assert.match(blogConfig, /label:\s*['"]Blog['"],\s*link:\s*['"]\/journal\/releases\/['"]/);
  assert.match(blogConfig, /topicOptions:\s*\{\s*exclude:/);
  assert.equal(await exists(join(blog, 'src/content/docs/journal/releases/first-post.mdx')), true);
  assert.equal(await exists(join(blog, 'src/content/docs/blog')), false);
  const blogGuide = await readFile(join(blog, 'src/content/docs/getting-started.mdx'), 'utf8');
  assert.match(blogGuide, /src\/content\/docs\/journal\/releases\//);
  const blogReadme = await readFile(join(blog, 'README.md'), 'utf8');
  assert.match(blogReadme, /src\/content\/docs\/journal\/releases\//);
  const blogPost = await readFile(join(blog, 'src/content/docs/journal/releases/first-post.mdx'), 'utf8');
  assert.match(blogPost, /sidebar:\n\s+hidden: true/);

  // Exercise feature installation against a freshly generated docs-only project.
  const { addFeature } = await import(new URL('../bin/add-feature.mjs', import.meta.url));
  await addFeature({ feature: 'blog', directory: starter, blogPath: 'newsroom', install: false });
  await addFeature({ feature: 'versioning', directory: starter, versionSlug: '1.0.0', install: false });
  await addFeature({ feature: 'linksValidator', directory: starter, install: false });
  await addFeature({ feature: 'tags', directory: starter, install: false });
  await addFeature({ feature: 'imageZoom', directory: starter, install: false });
  await addFeature({ feature: 'astro-gallery', directory: starter, install: false });
  await addFeature({ feature: 'pwa', directory: starter, install: false });
  const pwaConfig = await readFile(join(starter, 'n0ct.config.mjs'), 'utf8');
  const galleryPackage = JSON.parse(await readFile(join(starter, 'package.json'), 'utf8'));
  assert.match(pwaConfig, /astroGallery:\s*\{\}/);
  assert.doesNotMatch(pwaConfig, /imageZoom:/);
  assert.equal(galleryPackage.dependencies['astro-gallery'], '^1.6.0');
  const pwaManifest = JSON.parse(await readFile(join(starter, 'public/manifest.webmanifest'), 'utf8'));
  assert.match(pwaConfig, /pwa: \{\}/);
  assert.equal(pwaManifest.display, 'standalone');
  assert.ok(pwaManifest.icons.some((icon) =>
    icon.type === 'image/svg+xml' && icon.src.endsWith('favicon.svg')
  ));
  assert.equal(pwaManifest.icons.some((icon) => /\.png$/i.test(icon.src)), false);
  const generatedWorker = await readFile(join(starter, 'public/sw.js'), 'utf8');
  assert.match(generatedWorker, /importScripts\(['"]\.\/n0ctane-notifications-sw\.js['"]\)/);
  const generatedNotificationWorker = await readFile(join(starter, 'public/n0ctane-notifications-sw.js'), 'utf8');
  assert.match(generatedNotificationWorker, /addEventListener\(['"]push['"]/);
  assert.match(generatedNotificationWorker, /addEventListener\(['"]notificationclick['"]/);
  assert.match(generatedNotificationWorker, /manifest\.webmanifest/);
  assert.match(generatedNotificationWorker, /icon: iconUrl, badge: iconUrl/);
  assert.match(generatedNotificationWorker, /setAppBadge/);
  assert.doesNotMatch(generatedNotificationWorker, /periodicsync|N0CT_NOTIFICATION_PREFERENCES|pollInterval/);
  assert.ok(await readFile(join(starter, 'public/offline.html'), 'utf8'));

  const upgradedConfig = await readFile(join(starter, 'n0ct.config.mjs'), 'utf8');
  assert.match(upgradedConfig, /prefix:\s*"newsroom"/);
  assert.match(upgradedConfig, /newsroom\/\*\*/);
  assert.match(upgradedConfig, /linksValidator:/);
  assert.match(upgradedConfig, /tags: \{\}/);
  assert.ok(upgradedConfig.includes("path.includes(prefixPath + '/')"));
  assert.equal(await exists(join(starter, 'src/content/docs/newsroom/first-post.mdx')), true);
  const upgradedSchema = await readFile(join(starter, 'src/content.config.ts'), 'utf8');
  assert.match(upgradedSchema, /blogSchema/);
  assert.match(upgradedSchema, /docsVersionsLoader/);
  assert.match(upgradedSchema, /n0ctTagsSchema/);

  // Simulate a project created with Starlight-N0ct 1.1.0 and upgrade each
  // v1.2.0 integration through the public add-feature path.
  const legacyConfigPath = join(legacy, 'n0ct.config.mjs');
  let legacyConfig = await readFile(legacyConfigPath, 'utf8');
  const legacyContentSchemaPath = join(legacy, 'src/content.config.ts');
  let legacyContentSchema = await readFile(legacyContentSchemaPath, 'utf8');
  legacyContentSchema = legacyContentSchema
    .replace("import { n0ctTagsSchema } from '@n0ctanedev/starlight-n0ct';\n", '')
    .replace('.merge(n0ctTagsSchema)', '');
  await writeFile(legacyContentSchemaPath, legacyContentSchema, 'utf8');
  for (const feature of ['quiz', 'codeblocks', 'katex', 'mermaid', 'pwa']) {
    legacyConfig = legacyConfig.replace(new RegExp('\\n\\s*' + feature + ': \\{\\},'), '');
    legacyConfig = legacyConfig.replace(new RegExp('\\n\\s*' + feature + ': false,'), '');
  }
  await writeFile(legacyConfigPath, legacyConfig, 'utf8');

  const legacyAstroPath = join(legacy, 'astro.config.mjs');
  let legacyAstro = await readFile(legacyAstroPath, 'utf8');
  legacyAstro = legacyAstro
    .replace('{ n0ctane, n0ctaneAstro }', '{ n0ctane }')
    .replace(/^\s*\.\.\.n0ctaneAstro\(n0ctConfig\),\r?\n/m, '');
  await writeFile(legacyAstroPath, legacyAstro, 'utf8');

  const legacyPackagePath = join(legacy, 'package.json');
  const legacyPackage = JSON.parse(await readFile(legacyPackagePath, 'utf8'));
  legacyPackage.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.1.0';
  for (const dependency of [
    'starlight-quiz',
    'starlight-codeblocks',
    '@astrojs/markdown-remark',
    '@astrojs/markdown-satteri',
    'satteri',
    'satteri-katex',
    'astro-mermaid',
    'mermaid',
    'katex',
    'rehype-katex',
    'remark-math',
  ]) delete legacyPackage.dependencies[dependency];
  if (legacyPackage.overrides) {
    delete legacyPackage.overrides.katex;
    delete legacyPackage.overrides['css-what'];
  }
  if (legacyPackage.resolutions) {
    delete legacyPackage.resolutions.katex;
    delete legacyPackage.resolutions['css-what'];
  }
  await writeFile(legacyPackagePath, JSON.stringify(legacyPackage, null, 2) + '\n', 'utf8');

  await addFeature({ feature: 'quiz', directory: legacy, install: false });
  await addFeature({ feature: 'codeblocks', directory: legacy, install: false });
  await addFeature({ feature: 'katex', directory: legacy, install: false });
  await addFeature({ feature: 'mermaid', directory: legacy, install: false });
  // PWA support shipped in 1.3.0; adding a later feature to a 1.3.x project
  // should advance the installed theme dependency to the current package version.
  const prePwaPackage = JSON.parse(await readFile(legacyPackagePath, 'utf8'));
  prePwaPackage.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.3.0';
  await writeFile(legacyPackagePath, JSON.stringify(prePwaPackage, null, 2) + '\n', 'utf8');
  await addFeature({ feature: 'pwa', directory: legacy, install: false });

  // Simulate a v1.5.3 project that predates the generic tags schema.
  const preTagsPackage = JSON.parse(await readFile(legacyPackagePath, 'utf8'));
  preTagsPackage.dependencies['@n0ctanedev/starlight-n0ct'] = '^1.5.3';
  await writeFile(legacyPackagePath, JSON.stringify(preTagsPackage, null, 2) + '\n', 'utf8');
  await addFeature({ feature: 'tags', directory: legacy, install: false });

  const upgradedLegacyConfig = await readFile(legacyConfigPath, 'utf8');
  for (const feature of ['quiz', 'codeblocks', 'katex', 'mermaid', 'pwa', 'tags']) {
    assert.match(upgradedLegacyConfig, new RegExp(feature + ': \\{\\}'));
  }
  const upgradedLegacyAstro = await readFile(legacyAstroPath, 'utf8');
  assert.match(upgradedLegacyAstro, /n0ctaneAstro/);
  assert.match(upgradedLegacyAstro, /\.\.\.n0ctaneAstro\(n0ctConfig\)/);

  const upgradedLegacySchema = await readFile(legacyContentSchemaPath, 'utf8');
  assert.match(upgradedLegacySchema, /n0ctTagsSchema/);
  const upgradedLegacyPackage = JSON.parse(await readFile(legacyPackagePath, 'utf8'));
  assert.equal(upgradedLegacyPackage.dependencies['@n0ctanedev/starlight-n0ct'], '^2.2.0');
  for (const dependency of [
    'starlight-quiz',
    'starlight-codeblocks',
    '@astrojs/markdown-remark',
    '@astrojs/markdown-satteri',
    'satteri',
    'satteri-katex',
    'astro-mermaid',
    'mermaid',
    'katex',
    'rehype-katex',
    'remark-math',
  ]) assert.ok(upgradedLegacyPackage.dependencies[dependency], dependency + ' should be installed');
  assert.equal(upgradedLegacyPackage.overrides.katex, '^0.19.1');
  assert.equal(upgradedLegacyPackage.resolutions.katex, '^0.19.1');
  assert.equal(upgradedLegacyPackage.overrides['css-what'], '^8.1.0');
  assert.equal(upgradedLegacyPackage.resolutions['css-what'], '^8.1.0');
  assert.ok(await readFile(join(legacy, 'public/manifest.webmanifest'), 'utf8'));
  const legacyPwaManifest = JSON.parse(await readFile(join(legacy, 'public/manifest.webmanifest'), 'utf8'));
  assert.ok(legacyPwaManifest.icons.some((icon) => icon.type === 'image/svg+xml'));

  // Verify the reverse feature order: versioning first, then Blog.
  await addFeature({ feature: 'versioning', directory: reverseOrder, versionSlug: '2.0.0', install: false });
  await addFeature({ feature: 'linksValidator', directory: reverseOrder, install: false });
  await addFeature({ feature: 'blog', directory: reverseOrder, blogPath: 'journal', install: false });
  const reverseConfig = await readFile(join(reverseOrder, 'n0ct.config.mjs'), 'utf8');
  assert.ok(reverseConfig.includes('journal/**'));
  assert.ok(reverseConfig.includes('linksValidator: {'));
  assert.ok(reverseConfig.includes('isBlog'));

  await installAndBuild(starter);
  await installAndBuild(blog);
  await installAndBuild(legacy);

  // npm excludes dotfiles from package tarballs; verify the regular template source is shipped.
  const rootPackage = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'));
  const packed = spawnSync('npm', ['pack', '--ignore-scripts', '--pack-destination', tempRoot], {
    cwd: packageRoot,
    encoding: 'utf8',
  });
  if (packed.error) throw packed.error;
  assert.equal(packed.status, 0, packed.stderr || packed.stdout);
  const archiveName = `${rootPackage.name.replace(/^@/, '').replace('/', '-')}-${rootPackage.version}.tgz`;
  const archivePath = join(tempRoot, archiveName);
  const archive = spawnSync('tar', ['-tzf', archivePath], { encoding: 'utf8' });
  if (archive.error) throw archive.error;
  assert.equal(archive.status, 0, archive.stderr || archive.stdout);
  const packageFiles = archive.stdout.split(/\\r?\\n/).filter(Boolean);
  for (const templateName of ['starter', 'blog', 'pwa-push']) {
    assert.ok(packageFiles.includes(`package/templates/${templateName}/gitignore.template`), `npm package must include templates/${templateName}/gitignore.template`);
  }

  console.log('Template smoke tests passed: starter and Blog scaffolding, custom Blog paths, optional Astro Gallery setup, core Image Zoom compatibility, legacy feature migrations, npm installs, materialized .gitignore files and packaged gitignore templates, PWA scaffolding, and Astro builds.');
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
