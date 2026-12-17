declare module 'astro-gallery' {
  import type { AstroIntegration } from 'astro';
  const gallery: (options?: Record<string, unknown>) => AstroIntegration;
  export default gallery;
}
