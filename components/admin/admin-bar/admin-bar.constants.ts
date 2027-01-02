import { isRouteEnabled } from '@/lib/config/modules';

const ALL_ITEMS = [
  { key: 'system', href: '/dashboard/admin/debug' },
  { key: 'logs', href: '/dashboard/logs' },
  { key: 'importLogs', href: '/dashboard/admin/import-logs' },
  { key: 'prompts', href: '/dashboard/admin/prompts' },
  { key: 'spotify', href: '/dashboard/admin/spotify-connect' },
  { key: 'driveVideos', href: '/dashboard/admin/drive-videos' },
] as const;

export type AdminBarKey = (typeof ALL_ITEMS)[number]['key'];

/** Without the pages that are switched off (AI prompts while AI is off). */
export const ADMIN_BAR_ITEMS = ALL_ITEMS.filter((item) => isRouteEnabled(item.href));

/** Pages that have their own navigation and so do not show the bar. */
export const ADMIN_BAR_HIDDEN_PREFIXES = [
  '/dashboard/admin/lab',
  '/dashboard/admin/repertoire-stats',
  '/dashboard/admin/data-quality',
  '/dashboard/admin/teacher-leads',
  '/dashboard/admin/recording-path',
] as const;

export function isAdminBarHidden(pathname: string): boolean {
  return ADMIN_BAR_HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function activeAdminBarKey(pathname: string): AdminBarKey | null {
  const hit = ADMIN_BAR_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  return hit ? hit.key : null;
}
