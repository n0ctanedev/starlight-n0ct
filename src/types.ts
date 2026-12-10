import type { StarlightUserConfig } from '@astrojs/starlight/types';

export type N0ctBadge = string | {
  text: string;
  variant?: 'note' | 'tip' | 'caution' | 'danger' | 'success' | 'default';
  class?: string;
};

/** Native Starlight sidebar entries accepted in manual `items` and `sidebar.extra`. */
export type N0ctNativeSidebarItem =
  | string
  | {
      label: string;
      link: string;
      attrs?: Record<string, string | number | boolean | undefined>;
      badge?: Exclude<N0ctBadge, string>;
      translations?: Record<string, string>;
    }
  | {
      slug: string;
      label?: string;
      attrs?: Record<string, string | number | boolean | undefined>;
      badge?: Exclude<N0ctBadge, string>;
      translations?: Record<string, string>;
    }
  | {
      label: string;
      items: N0ctNativeSidebarItem[];
      collapsed?: boolean;
      badge?: Exclude<N0ctBadge, string>;
      translations?: Record<string, string>;
    }
  | {
      autogenerate: {
        directory: string;
        collapsed?: boolean;
        attrs?: Record<string, string | number | boolean | undefined>;
      };
    };

export type N0ctPluginOptions = false | Record<string, unknown>;

/** Enable and customize server-originated PWA notification channels. */
export interface N0ctPwaNotificationsConfig {
  /** Disable notification controls and push subscription support. Defaults to true when this object is present. */
  enabled?: boolean;
  /** Cloudflare Worker URL deployed with n0ct pwa push setup. */
  push?: {
    /** Public base URL of the notification Worker, without a trailing slash. */
    endpoint: string;
  };
  /** Subscribe to the configured Blog RSS feed. Omit or set false to hide this channel. */
  blog?: false | true | {
    enabled?: boolean;
    /** Sender label shown as the notification title. Defaults to "News". */
    sender?: string;
    /** Override the Blog RSS URL. Relative paths are resolved from the site's base URL. */
    feedUrl?: string;
  };
  /** Notify from the hardcoded integrations.announcement.announcements array. */
  announcements?: false | true | {
    enabled?: boolean;
    /** Sender label shown as the notification title. Defaults to "Updates". */
    sender?: string;
  };
}


