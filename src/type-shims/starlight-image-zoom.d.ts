import type { StarlightPlugin } from '@astrojs/starlight/types';
declare const createPlugin: (options?: Record<string, unknown>) => StarlightPlugin;
export default createPlugin;


declare module 'starlight-image-zoom/components' {
  export const Zoom: any;
}
