import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pagePath = join(root, 'docs', 'dist', 'showcase', 'index.html');
const html = await readFile(pagePath, 'utf8');
const groups = (html.match(/class="scb-tabs"/g) ?? []).length;

if (groups === 0 || !html.includes('data-scb-control="tabs"') || !html.includes('data-scb-code-tabs=')) {
  throw new Error(
    'The built Showcase page does not contain a processed :::code-tabs group. ' +
    'Check that the active Markdown processor has the starlight-codeblocks directive plugin.',
  );
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  }));
  return nested.flat();
}

const outputFiles = await listFiles(join(root, 'docs', 'dist'));
const tabsModule = outputFiles.find((path) => /(?:^|[\\/])scb-code-tabs\.[\w-]+\.js$/.test(path));

if (!tabsModule) {
  throw new Error(
    'The code-tabs client module was not emitted into the demo build. ' +
    'Check that starlight-codeblocks has its codeTabs feature enabled.',
  );
}

// Verify the actual HTML output selects the matching topic sidebar on each
// topic landing page and preserves the Blog link injected by starlight-blog.
const topicSidebarChecks = [
  {
    page: 'components/index.html',
    required: ['/components/', '/components/callout/', '/components/kbd/', '/blog/'],
    forbidden: ['/guides/configuration/', '/reference/config-api/'],
  },
  {
    page: 'guides/index.html',
    required: ['/guides/', '/guides/configuration/', '/blog/'],
    forbidden: ['/components/callout/', '/reference/config-api/'],
  },
  {
    page: 'showcase/index.html',
    required: ['/showcase/', '/blog/'],
    forbidden: ['/components/callout/', '/reference/config-api/'],
  },
  {
    page: 'reference/index.html',
    required: ['/reference/', '/reference/config-api/', '/blog/'],
    forbidden: ['/guides/configuration/', '/components/callout/'],
  },
];

for (const check of topicSidebarChecks) {
  const pageHtml = await readFile(join(root, 'docs', 'dist', check.page), 'utf8');
  const navStart = pageHtml.indexOf('<nav aria-label="Main navigation">');
  const navEnd = navStart === -1 ? -1 : pageHtml.indexOf('</nav>', navStart);

  if (navStart === -1 || navEnd === -1) {
    throw new Error(`[sidebar-topics] ${check.page} is missing its main navigation.`);
  }

  const navHtml = pageHtml.slice(navStart, navEnd + '</nav>'.length);
  const hrefs = [...navHtml.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  const hasPath = (suffix) => hrefs.some((href) => href.endsWith(suffix));

  for (const path of check.required) {
    if (!hasPath(path)) {
      throw new Error(`[sidebar-topics] ${check.page} is missing expected sidebar link "${path}".`);
    }
  }

  for (const path of check.forbidden) {
    if (hasPath(path)) {
      throw new Error(`[sidebar-topics] ${check.page} incorrectly contains sidebar link "${path}".`);
    }
  }
}

const showcase = await readFile(join(root, 'docs', 'dist', 'showcase', 'index.html'), 'utf8');
const hasImageZoomRuntime = (pageHtml) =>
  /<starlight-image-zoom(?:\s[^>]*)?>/.test(pageHtml) &&
  pageHtml.includes('starlight-image-zoom-dialog');

const hasZoomedMarkdownImage = (pageHtml, alt) => {
  const image = pageHtml.indexOf(`alt="${alt}"`);
  const wrapper = image < 0 ? -1 : pageHtml.lastIndexOf('<starlight-image-zoom-zoomable', image);
  const wrapperEnd = wrapper < 0 ? -1 : pageHtml.indexOf('</starlight-image-zoom-zoomable>', wrapper);
  return image >= 0 && wrapper >= 0 && wrapperEnd > image;
};

if (!hasImageZoomRuntime(showcase)) {
  throw new Error('[image-zoom] The Showcase page is missing the Image Zoom runtime component and dialog template.');
}
const themeZoomable = showcase.indexOf('<starlight-image-zoom-zoomable');
const themeZoomableOpenEnd = themeZoomable < 0 ? -1 : showcase.indexOf('>', themeZoomable);
const themeZoomableContent = themeZoomableOpenEnd < 0 ? '' : showcase.slice(themeZoomableOpenEnd + 1);
const themeFirstChild = themeZoomableContent.match(/^\s*(?:<!--[\s\S]*?-->\s*)*<([a-z][\w:-]*)\b/i)?.[1]?.toLowerCase();
const themeZoomButton = themeZoomableContent.indexOf('<button');
if (themeFirstChild !== 'svg' || themeZoomButton < 0) {
  throw new Error('[image-zoom] ThemeSvg must expose its inline SVG as the first direct Zoom child.');
}

const expeditionPage = await readFile(join(root, 'docs', 'dist', 'showcase', 'expedition', 'index.html'), 'utf8');
if (!expeditionPage.includes('N0ctane field notes')) {
  throw new Error('[image-showcase] The custom Expedition preview route was not emitted.');
}

const imageShowcase = await readFile(join(root, 'docs', 'dist', 'showcase', 'images', 'index.html'), 'utf8');
const markdownImageAlt = 'Illustrated coastline beneath a wide summer sky';
if (!hasImageZoomRuntime(imageShowcase) || !hasZoomedMarkdownImage(imageShowcase, markdownImageAlt)) {
  throw new Error('[image-zoom] The Markdown coastline image must be wrapped by the core zoom plugin and have its runtime mounted.');
}

const blogPage = await readFile(join(root, 'docs', 'dist', 'blog', 'introducing-n0ctane-0-2-0', 'index.html'), 'utf8');
if (!hasImageZoomRuntime(blogPage) || !hasZoomedMarkdownImage(blogPage, markdownImageAlt)) {
  throw new Error('[image-zoom] The Blog Markdown image must be wrapped by Image Zoom and have its runtime mounted.');
}
for (const feature of ['JustifiedGallery', 'ImageGallery', 'EditorialGallery', 'SlideshowGallery', 'CarouselGallery', 'AccordionGallery', 'ImageTimeline', 'MapGallery', 'Expedition']) {
  if (!imageShowcase.includes(feature)) throw new Error(`[image-showcase] Missing ${feature} from the rendered image features page.`);
}

console.log('[sidebar-topics] Verified topic sidebars, code tabs, Markdown image zoom, and the rendered image-feature showcase.');
