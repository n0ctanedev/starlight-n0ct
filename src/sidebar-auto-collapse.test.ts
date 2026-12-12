import { describe, expect, it } from 'vitest';
import {
  isSidebarGroupOpen,
  shouldRestorePersistedSidebarGroups,
} from './components/sidebar-auto-collapse.ts';

describe('sidebar auto-collapse', () => {
  it('opens a group containing the current page', () => {
    expect(isSidebarGroupOpen(true, true, true)).toBe(true);
    expect(isSidebarGroupOpen(true, false, true)).toBe(true);
  });

  it('keeps inactive groups closed when auto-collapse is enabled', () => {
    expect(isSidebarGroupOpen(false, false, true)).toBe(false);
    expect(isSidebarGroupOpen(false, undefined, true)).toBe(false);
  });

  it('honors the configured collapsed state when auto-collapse is disabled', () => {
    expect(isSidebarGroupOpen(false, true, false)).toBe(false);
    expect(isSidebarGroupOpen(false, false, false)).toBe(true);
    expect(isSidebarGroupOpen(true, true, false)).toBe(true);
  });

  it('skips persisted desktop group restoration only in auto-collapse mode', () => {
    expect(shouldRestorePersistedSidebarGroups(true)).toBe(false);
    expect(shouldRestorePersistedSidebarGroups(false)).toBe(true);
  });
});
