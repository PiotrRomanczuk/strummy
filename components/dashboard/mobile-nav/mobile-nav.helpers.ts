import { getMobilePrimaryIds } from '@/components/navigation/menu.constants';
import { getSidebarGroups, type RoleFlags, type SidebarGroup } from '../sidebar/sidebar.helpers';
import { isActive } from '../sidebar/Sidebar.NavItem';

export interface MobileNavModel {
  /** Bar items, in bar order (the "More" slot is rendered by the component). */
  primary: SidebarGroup['items'];
  /** The rest of the role's menu, grouped; never contains a bar item. */
  more: SidebarGroup[];
  /** Every path of the role's menu, for active-state resolution. */
  allPaths: string[];
}

/** Splits the role's menu (single source: menu.constants) into bar + "More". */
export function getMobileNav(roles: RoleFlags): MobileNavModel {
  const groups = getSidebarGroups(roles);
  const items = groups.flatMap((g) => g.items);
  const ids = getMobilePrimaryIds(roles);
  const primary = ids
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const primaryIds = new Set(primary.map((item) => item.id));
  const more = groups
    .map((g) => ({ ...g, items: g.items.filter((item) => !primaryIds.has(item.id)) }))
    .filter((g) => g.items.length > 0);
  return { primary, more, allPaths: items.map((item) => item.path) };
}

/**
 * Pages that are not a menu item for every role but still deserve a title in
 * the phone top bar; before #3755 these read just "Strummy".
 */
const EXTRA_TITLES: ReadonlyArray<{ path: string; id: string }> = [
  { path: '/dashboard/notifications', id: 'notifications' },
  { path: '/dashboard/settings', id: 'settings' },
  { path: '/dashboard/billing', id: 'billing' },
  { path: '/dashboard/tasks', id: 'tasks' },
  { path: '/dashboard/theory', id: 'theory' },
  { path: '/dashboard/practice', id: 'practice' },
  { path: '/dashboard/calendar', id: 'calendar' },
  // Out of the menu while SHOW_TOOL_PAGES is off, still open by address.
  { path: '/dashboard/exercises', id: 'exercises' },
  { path: '/dashboard/fretboard', id: 'fretboard' },
  { path: '/dashboard/skills', id: 'practice-tools' },
  { path: '/dashboard/my-skills', id: 'my-skills' },
  { path: '/dashboard/admin/debug', id: 'debug' },
  { path: '/dashboard/admin/prompts', id: 'prompts' },
];

/** Nav-namespace key for the current page, or null when nothing matches. */
export function getPageTitleId(pathname: string | null, roles: RoleFlags): string | null {
  const items = getSidebarGroups(roles).flatMap((g) => g.items);
  const allPaths = items.map((item) => item.path);
  const hit = items.find((item) => isActive(pathname, item.path, item.id === 'home', allPaths));
  if (hit) return hit.id;
  const extra = EXTRA_TITLES.find((e) => pathname === e.path || pathname?.startsWith(`${e.path}/`));
  return extra?.id ?? null;
}

/** Pages where the floating primary action (new lesson) is shown. */
export function showsPrimaryAction(pathname: string | null): boolean {
  return pathname === '/dashboard' || pathname === '/dashboard/lessons';
}

/** Screens that pin their own action bar to the bottom of a phone screen. */
const OWN_BOTTOM_BAR: ReadonlyArray<RegExp> = [
  /^\/dashboard\/songs\/new$/,
  /^\/dashboard\/songs\/[^/]+\/edit$/,
  /^\/dashboard\/ai\/chat$/,
];

/** True where the bottom bar steps aside, so it never covers that screen's own bar. */
export function hidesMobileNav(pathname: string | null): boolean {
  return pathname !== null && OWN_BOTTOM_BAR.some((pattern) => pattern.test(pathname));
}
