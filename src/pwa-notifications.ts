import type { N0ctConfig, N0ctPwaNotificationsConfig } from './types.js';

export interface N0ctPwaAnnouncementItem {
  id: string;
  content: string | Record<string, string>;
  href?: string;
  startDate?: string;
  endDate?: string;
}

export interface N0ctPwaNotificationsManifest {
  version: 1;
  /** Legacy hours field retained for existing generated manifests. */
  pollIntervalHours: number;
  pollIntervalMinutes: number;
  pollIntervalsMinutes: number[];
  blog: {
    enabled: boolean;
    sender: string;
    feedUrl: string;
  };
  announcements: {
    enabled: boolean;
    sender: string;
    items: N0ctPwaAnnouncementItem[];
  };
}

export interface N0ctPwaNotificationsRuntime {
  enabled: true;
  /** Legacy hours field retained for existing runtime consumers. */
  pollIntervalHours: number;
  pollIntervalMinutes: number;
  pollIntervalsMinutes: number[];
  blog: { enabled: boolean; sender: string };
  announcements: { enabled: boolean; sender: string };
}

export interface N0ctPwaNotificationsSetup {
  manifest: N0ctPwaNotificationsManifest;
  runtime: N0ctPwaNotificationsRuntime;
}

type ChannelOptions = false | true | { enabled?: boolean; sender?: string; feedUrl?: string };
type AnnouncementChannelOptions = false | true | { enabled?: boolean; sender?: string };

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function isEnabled(value: ChannelOptions | AnnouncementChannelOptions | undefined): boolean {
  if (value === undefined || value === false) return false;
  if (value === true) return true;
  return value.enabled !== false;
}

const DEFAULT_POLL_INTERVALS_MINUTES = [30, 60, 360, 720, 1440];

function normalizePollIntervals(value: number[] | undefined): number[] {
  if (value === undefined) return [...DEFAULT_POLL_INTERVALS_MINUTES];
  if (!Array.isArray(value)) return [...DEFAULT_POLL_INTERVALS_MINUTES];
  return [...new Set(value.filter((minutes) =>
    Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 1440
  ))].sort((left, right) => left - right);
}

function nearestPollInterval(requested: number, allowed: number[]): number {
  if (allowed.length === 0) return requested;
  return allowed.reduce((best, current) => {
    const currentDistance = Math.abs(current - requested);
    const bestDistance = Math.abs(best - requested);
    return currentDistance < bestDistance || (currentDistance === bestDistance && current > best)
      ? current
      : best;
  });
}

function senderLabel(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 48) : fallback;
}

function normalizeFeedUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return trimmed.replace(/^\/+/, '').replace(/\/{2,}/g, '/');
}

function announcementContent(value: unknown): string | Record<string, string> | undefined {
  if (typeof value === 'string') return value;
  const record = asRecord(value);
  if (!record) return undefined;
  const entries = Object.entries(record).filter(([, text]) => typeof text === 'string');
  return entries.length ? Object.fromEntries(entries) as Record<string, string> : undefined;
}

/**
 * Convert the developer's PWA notification choices, Blog RSS settings, and
 * hardcoded starlight-announcement entries into a static service-worker source.
 * No remote announcement feed is used: announcements are compiled from the
 * project's n0ct.config.mjs at build time.
 */
export function createN0ctPwaNotificationsSetup(
  config: N0ctConfig,
): N0ctPwaNotificationsSetup | undefined {
  const pwa = config.integrations?.pwa;
  if (!pwa || pwa.notifications === undefined || pwa.notifications === false) {
    return undefined;
  }

  const notifications = pwa.notifications;
  if (notifications.enabled === false) return undefined;

  const blogChannel = notifications.blog as ChannelOptions | undefined;
  const blogOptions = asRecord(config.integrations?.blog);
  const customFeedUrl = blogChannel && typeof blogChannel === 'object' ? blogChannel.feedUrl : undefined;
  const blogPrefix = typeof blogOptions?.prefix === 'string' && blogOptions.prefix.trim()
    ? blogOptions.prefix.trim()
    : 'blog';
  const blogRssEnabled = config.integrations?.blog !== false && blogOptions?.rss !== false;
  const blogEnabled = isEnabled(blogChannel)
    && (typeof customFeedUrl === 'string' || blogRssEnabled);
  const blogFeedUrl = normalizeFeedUrl(
    typeof customFeedUrl === 'string' && customFeedUrl.trim()
      ? customFeedUrl
      : blogPrefix.replace(/^\/+|\/+$/g, '') + '/rss.xml',
  );
  const blogSender = senderLabel(
    blogChannel && typeof blogChannel === 'object' ? blogChannel.sender : undefined,
    'News',
  );

  const announcementChannel = notifications.announcements as AnnouncementChannelOptions | undefined;
  const announcementOptions = asRecord(config.integrations?.announcement);
  const rawAnnouncements = Array.isArray(announcementOptions?.announcements)
    ? announcementOptions.announcements
    : [];
  const announcements = rawAnnouncements.flatMap((value): N0ctPwaAnnouncementItem[] => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id.trim()) return [];
    const body = announcementContent(item.content);
    if (!body) return [];
    const link = asRecord(item.link);
    const href = typeof link?.href === 'string' && link.href.trim()
      ? link.href.trim()
      : undefined;
    return [{
      id: item.id,
      content: body,
      ...(href ? { href } : {}),
      ...(typeof item.startDate === 'string' ? { startDate: item.startDate } : {}),
      ...(typeof item.endDate === 'string' ? { endDate: item.endDate } : {}),
    }];
  });
  const announcementsEnabled = isEnabled(announcementChannel)
    && config.integrations?.announcement !== false
    && announcements.length > 0;
  const announcementsSender = senderLabel(
    announcementChannel && typeof announcementChannel === 'object' ? announcementChannel.sender : undefined,
    'Updates',
  );

  if (!blogEnabled && !announcementsEnabled) return undefined;

  const requestedHours = Number(notifications.pollIntervalHours ?? 6);
  const requestedMinutes = Number.isFinite(requestedHours)
    ? Math.min(1440, Math.max(1, Math.round(requestedHours * 60)))
    : 360;
  const pollIntervalsMinutes = normalizePollIntervals(notifications.pollIntervalsMinutes);
  const pollIntervalMinutes = nearestPollInterval(requestedMinutes, pollIntervalsMinutes);
  const pollIntervalHours = pollIntervalMinutes / 60;

  const manifest: N0ctPwaNotificationsManifest = {
    version: 1,
    pollIntervalHours,
    pollIntervalMinutes,
    pollIntervalsMinutes,
    blog: {
      enabled: blogEnabled,
      sender: blogSender,
      feedUrl: blogFeedUrl,
    },
    announcements: {
      enabled: announcementsEnabled,
      sender: announcementsSender,
      items: announcementsEnabled ? announcements : [],
    },
  };

  return {
    manifest,
    runtime: {
      enabled: true,
      pollIntervalHours,
      pollIntervalMinutes,
      pollIntervalsMinutes,
      blog: { enabled: blogEnabled, sender: blogSender },
      announcements: { enabled: announcementsEnabled, sender: announcementsSender },
    },
  };
}
