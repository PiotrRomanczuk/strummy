import type { UserListFilters, UserListRow } from '@/lib/services/users-list-queries';

export type AccountState = 'none' | 'invited' | 'active' | 'deactivated';
export type StatusTab = 'active' | 'unclaimed' | 'inactive' | 'archived';

export const initialsFor = (name: string | null, email: string | null): string => {
  const src = (name && name.trim()) || (email && email.trim()) || '?';
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0] ?? '?')[0].toUpperCase();
};

/**
 * The address to (re)invite this person at, or null if they need no invite.
 *
 * Anyone who has never signed in is still unclaimed, whether or not an invite
 * has already gone out. Keying this off `isShadow` alone meant the button
 * vanished the moment the first invite was sent -- and since invite links
 * expire, a student who missed the window had no way back in.
 *
 * Shadow rows carry a placeholder in `email`, so their real address lives in
 * `inviteEmail`; once invited, the address has moved to `email`.
 */
export const inviteAddressFor = (r: UserListRow): string | null => {
  if (r.hasSignedIn || !r.isActive) return null;
  return (r.isShadow ? r.inviteEmail : r.email) || null;
};

/** Design v2 "Konto" column: deactivated wins, then signed in, then shadow vs invited. */
export const accountStateFor = (r: UserListRow): AccountState => {
  if (!r.isActive) return 'deactivated';
  if (r.hasSignedIn) return 'active';
  return r.isShadow ? 'none' : 'invited';
};

/** Which status tab the URL parameters select. Anything unknown is the default tab. */
export const activeTabFor = (f: UserListFilters): StatusTab => {
  if (f.role === 'shadow') return 'unclaimed';
  if (f.active === 'false') return 'inactive';
  if (f.studentStatus === 'archived') return 'archived';
  return 'active';
};

/** URL for a list state. Empty values are left out so the default list has a clean URL. */
export const usersListHref = (f: UserListFilters): string => {
  const params = new URLSearchParams();
  if (f.search) params.set('search', f.search);
  if (f.role) params.set('role', f.role);
  if (f.active) params.set('active', f.active);
  if (f.studentStatus) params.set('studentStatus', f.studentStatus);
  const qs = params.toString();
  return qs ? `/dashboard/users?${qs}` : '/dashboard/users';
};

/**
 * Filters after picking a tab: search stays, a real role filter stays (except
 * the "unclaimed" pseudo-role, which the tab owns), the tab sets its own parameter.
 */
export const filtersForTab = (f: UserListFilters, tab: StatusTab): UserListFilters => {
  const base: UserListFilters = {
    search: f.search,
    role: f.role === 'shadow' ? undefined : f.role,
  };
  if (tab === 'unclaimed') return { search: f.search, role: 'shadow' };
  if (tab === 'inactive') return { ...base, active: 'false' };
  if (tab === 'archived') return { ...base, studentStatus: 'archived' };
  return base;
};

export const hasAnyFilter = (f: UserListFilters): boolean =>
  Boolean(f.search || f.role || f.active || f.studentStatus);

/**
 * Filters the list query runs with. The default "Aktywni" tab carries no URL
 * parameters, but it must still leave out deactivated and archived people, who
 * have their own tabs; the other tabs already set their parameter.
 */
export const queryFiltersFor = (f: UserListFilters): UserListFilters =>
  activeTabFor(f) === 'active' ? { ...f, active: 'true', studentStatus: 'active' } : f;
