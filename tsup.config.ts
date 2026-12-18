import { defineConfig } from 'tsup';

const bundledStarlightPlugins = [
  'starlight-quiz',
  'starlight-base-path',
  'starlight-announcement',
  'starlight-blog',
  'starlight-image-zoom',
  'starlight-kbd',
  'starlight-llm-actions',
  'starlight-llms-txt',
  'starlight-scroll-to-top',
  'starlight-sidebar-swipe',
  'starlight-links-validator',
  'starlight-versions',
];

export default defineConfig({
  entry: ['src/index.ts', 'src/sidebar-topics-middleware.ts', 'src/pomodoro.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  bundle: true,
  splitting: false,
  sourcemap: true,
  clean: false,
  dts: true,

  noExternal: bundledStarlightPlugins,

  external: [
    '@astrojs/markdown-remark',
    '@astrojs/markdown-satteri',
    'satteri',
    'satteri-katex',
    'katex',
    '@astrojs/starlight',
    '@astrojs/starlight/types',
    '@tailwindcss/vite',
    'astro',
    'astro/zod',
    'astro-icon',
    'astro-icon/components',
    // Loaded dynamically only when integrations.astroGallery is enabled.
    'astro-gallery',
    'starlight-codeblocks',
    // Keep the upstream route middleware as a runtime import so its virtual
    // config modules are resolved by Astro's Vite build.
    'starlight-sidebar-topics/middleware',
  ],

  banner: {
    js: [
      'import { createRequire as __n0ctCreateRequire } from "node:module";',
      'const require = __n0ctCreateRequire(import.meta.url);',
    ].join('\n'),
  },
});
