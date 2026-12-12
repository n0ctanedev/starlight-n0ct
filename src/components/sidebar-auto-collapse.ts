/**
 * Starlight's SidebarPersister restores saved group state through
 * SidebarRestorePoint elements on desktop. Auto-collapse must use the
 * current route's server-rendered state instead of those saved values.
 */
export function shouldRestorePersistedSidebarGroups(autoCollapse: boolean): boolean {
  return !autoCollapse;
}

/** Resolve the initial open state of a sidebar group from the current route. */
export function isSidebarGroupOpen(
  active: boolean,
  collapsed: boolean | undefined,
  autoCollapse: boolean,
): boolean {
  return active || (!autoCollapse && !collapsed);
}
