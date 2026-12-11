import { defineConfig } from 'tsup';

// Export the pure search helpers as a browser-safe subpath. Keep this entry
// separate from the package root, which includes Astro and Node integrations.
export default defineConfig({
  entry: ['src/search-ranking.ts'],
  format: ['esm'],
  target: 'es2022',
  platform: 'browser',
  bundle: true,
  splitting: false,
  sourcemap: true,
  clean: false,
  dts: true,
});
