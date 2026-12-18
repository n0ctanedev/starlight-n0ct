---
title: Integrations
description: Enable and configure the Starlight plugins and Astro integrations bundled with N0ctane.
---

N0ctane brings together bundled Starlight plugins and Astro-side rendering integrations. Optional integrations use an options object to enable them, or `false` to disable them. Starlight Image Zoom is a core feature and is always enabled; it is not an optional integration.

## Available integrations

| Key | What it adds | Integration layer |
|---|---|---|
| basePath | Prefixes root-relative links using Astro's configured base path | Starlight plugin |
| announcement | Adds an announcement banner | Starlight plugin |
| kbd | Adds keyboard shortcut notation and keycap support | Starlight plugin |
| llmsTxt | Generates LLM-friendly documentation index files | Starlight plugin |
| scrollToTop | Adds a floating scroll-to-top control | Starlight plugin |
| llmActions | Adds copy/view Markdown, PDF, and open-in-LLM page actions | Starlight plugin |
| sidebarSwipe | Adds touch-swipe sidebar navigation | Starlight plugin |
| linksValidator | Checks internal links during builds | Starlight plugin |
| blog | Adds posts, tags, author pages, RSS, and reading metrics | Starlight plugin |
| astroGallery | Adds folder-driven galleries, EXIF timelines, GPS photo maps, and full-page Expeditions | Optional Astro integration |
| quiz | Adds interactive quizzes and aggregate progress tracking | Starlight plugin |
| codeblocks | Adds advanced code-block features on top of Expressive Code | Starlight plugin |
| katex | Renders mathematical expressions and mhchem chemistry notation | Astro / Unified Markdown |
| mermaid | Renders Mermaid diagrams from fenced code blocks | Astro integration |
| pwa | Adds an installable web app manifest, offline caching, and an optional browser install button | Astro + static public assets |
| tags | Adds page-frontmatter tags below the title and exposes them to Pagefind metadata | N0ctane Starlight integration |

## Example configuration

~~~js
integrations: {
  basePath: {},
  announcement: { announcements: [{ content: 'Welcome to the documentation!' }] },
  kbd: {},
  llmsTxt: {},
  scrollToTop: { smoothScroll: true },
  llmActions: {},
  sidebarSwipe: {},
  linksValidator: {},
  blog: {
    title: 'News',
    prefix: 'news',
    navigation: 'header-end',
    metrics: { readingTime: true, words: 'rounded' },
  },
  tags: {},
  astroGallery: { imagesDir: 'assets/images', imageFormat: 'webp' },
  quiz: {},
  codeblocks: {
    focus: { style: 'dim' },
    annotations: { style: 'outline' },
    expandable: { lines: 20 },
    runnable: false,
  },
  katex: {},
  mermaid: {},
  pwa: { installButton: true, themeColor: '#0B0D17' },
},
~~~

Codeblocks is already enabled in N0ctane projects with its existing notation, line-state, word-diff, shell-copy, and code-tab options. The upstream defaults enable its other features unless you provide `integrations.codeblocks.only` to select a smaller set. Use `integrations.codeblocks` to customize it, or set it to `false` to disable it. Quiz, KaTeX, Mermaid, and Astro Gallery are optional: add an options object to enable each one. Image Zoom remains enabled independently of this configuration.

## Astro-side integrations

KaTeX, Mermaid, and Astro Gallery are registered in Astro's integration pipeline. Use the exported `n0ctaneAstro()` helper before Starlight. The gallery integration dynamically loads `astro-gallery` only when enabled, so projects that do not use it do not need the package:

~~~js
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import n0ctConfig from './n0ct.config.mjs';
import { n0ctane, n0ctaneAstro } from '@n0ctanedev/starlight-n0ct';

export default defineConfig({
  integrations: [
    ...n0ctaneAstro(n0ctConfig),
    starlight(n0ctane(n0ctConfig)),
  ],
});
~~~

The official starter templates already include this setup. N0ctane composes the setup hooks: it creates the Unified processor with math support, lets `astro-mermaid` append diagram transforms, and then registers Astro Gallery when configured. Keep the helper before Starlight in your Astro integrations array. Use `npx @n0ctanedev/starlight-n0ct add astro-gallery` to install the optional package and set `integrations.astroGallery: {}`.

## Upstream configuration

Each feature has a short N0ctane overview and a link to its full upstream documentation:

- [KaTeX + mhchem](/integrations/katex/)
- [Interactive quizzes](/integrations/quiz/)
- [Advanced code blocks](/integrations/codeblocks/)
- [Mermaid diagrams](/integrations/mermaid/)
- [Image Zoom (core)](https://github.com/HiDeoo/starlight-image-zoom)
- [Astro Gallery](https://github.com/SlashGordon/astro-gallery)
- [Progressive Web App support](/integrations/pwa/)

## LLM indexes

The dedicated llmsTxt integration owns the site-level indexes by default. If you want starlight-llm-actions to generate them instead, disable the dedicated plugin:

~~~js
integrations: {
  llmsTxt: false,
  llmActions: {},
},
~~~

Enabling both generators for the same routes is rejected.

## Keyboard defaults

When kbd is enabled and no custom types are supplied, N0ctane adds macOS, Windows, and Linux presets. Linux is the fallback. A global keyboard layout picker appears only when you explicitly enable globalPicker in the kbd options.

## Page tags schema

Run `npx @n0ctanedev/starlight-n0ct add tags` to add the schema extension to an existing project. New project templates include it automatically. A page can then use a `tags` string array in its frontmatter; N0ctane renders chips beneath the title and adds a searchable Pagefind `tags` metadata field. The default tag metadata weight is 6 and can be overridden with `search.ranking.metaWeights.tags`.

## Blog navigation and search

The Blog integration forwards its upstream options. Set `integrations.blog.title` to rename the Blog link in the navbar; the same text labels the Blog checkbox in the contextual search dialog. Set `integrations.blog.prefix` to choose the route prefix (for example, `news` makes the Blog index `/news/`). In search, the checkbox is shown only while Blog is enabled and is unchecked by default: checking it includes Blog pages alongside documentation, while leaving it unchecked keeps results to documentation pages. The filter follows the configured prefix and Astro base path.

~~~js
integrations: {
  blog: {
    title: 'News',
    prefix: 'news',
    navigation: 'header-end',
  },
},
~~~

## Blog schema

The Blog integration reads metadata from the docs content collection. Merge blogSchema into docsSchema in your content configuration. Both generated templates already do this. The post-init command performs this update, creates an initial post with sidebar.hidden enabled, and adds route exclusions for topic navigation and link validation. Run `npx @n0ctanedev/starlight-n0ct add blog` to enable it in an existing project.

## Sidebar and versioning interactions

List/dropdown sidebar topics and Blog route generation can share the same site. Blog-generated routes should remain excluded from topic routing where needed. Documentation versioning is configured separately and should generally exclude blog routes so posts keep stable URLs. Adding Blog or versioning with `n0ct add` keeps this exclusion in place regardless of which feature is enabled first. See the [existing-project feature guide](/guides/features/).

## Upstream documentation

- [Announcement](https://github.com/frostybee/starlight-announcement)
- [Keyboard](https://github.com/HiDeoo/starlight-kbd)
- [LLMs.txt](https://github.com/delucis/starlight-llms-txt)
- [Scroll to top](https://github.com/frostybee/starlight-scroll-to-top)
- [LLM Actions](https://github.com/holdenhewett/starlight-llm-actions)
- [Sidebar swipe](https://github.com/trueberryless-org/starlight-sidebar-swipe)
- [Links validator](https://github.com/HiDeoo/starlight-links-validator)
- [Blog](https://github.com/HiDeoo/starlight-blog)
- [Image zoom](https://github.com/HiDeoo/starlight-image-zoom)
- [Quiz](https://ewels.github.io/starlight-quiz/)
- [Codeblocks](https://ewels.github.io/starlight-codeblocks/)
- [KaTeX](https://katex.org/docs)
- [Mermaid](https://www.npmjs.com/package/astro-mermaid)

## PWA registration

The PWA integration adds the web app manifest and Apple touch-icon metadata to every Starlight page, then registers the generated service worker in production builds. The `n0ct add pwa` command creates the public manifest, 192px/512px PNG icons, offline page, and worker. You can disable worker caching with `serviceWorker: false`, or hide the custom install button with `installButton: false`. Manifest details such as `start_url`, `scope`, icons, and display mode remain editable in `public/manifest.webmanifest`.
