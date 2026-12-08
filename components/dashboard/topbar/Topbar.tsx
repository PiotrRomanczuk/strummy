import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { SidebarMobileSheet, getRoleLabel } from '@/components/dashboard/sidebar';
import { DatabaseStatus } from '@/components/debug/DatabaseStatus';
import { TopbarActions } from './Topbar.Actions';
import { TopbarRoleSwitcher } from './Topbar.RoleSwitcher';
import { TopbarSearch } from './Topbar.Search';

interface TopbarProps {
  /** profiles.id (not the auth id) — keys the unread-notification badge. */
  profileId?: string | null;
  email: string;
  fullName?: string | null;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isParent?: boolean;
  /** Shows the admin-only Lab entry in the mobile menu (private data hub on this machine). */
  hasPrivateData?: boolean;
}

/** Claude Design `TopBar`: 56px paper bar — search pill, week chip, bell, New lesson. */
export async function Topbar({
  profileId = null,
  email,
  fullName,
  isAdmin,
  isTeacher,
  isStudent,
  isParent = false,
  hasPrivateData = false,
}: TopbarProps) {
  // A parent who is also a student (or staff) has the family dashboard as one
  // more view (`?view=parent`, resolveActiveView). A parent-only account never
  // reaches this bar — the layout gives it the family portal bar instead.
  const roleCount = [isAdmin, isTeacher, isStudent, isParent].filter(Boolean).length;
  const hasMultipleRoles = roleCount > 1;
  const roles = { isAdmin, isTeacher, isStudent, isParent, hasPrivateData };
  const tRoles = await getTranslations('Roles');
  const roleLabel = getRoleLabel(roles, tRoles);
  const isStaff = isAdmin || isTeacher;
  // Read at request time on the server — avoids relying on NEXT_PUBLIC_* being
  // inlined into the client bundle (which is stale until a full dev restart).
  const hasLocalDb = !!process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;

  return (
    <header
      className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--rule)] bg-[var(--paper)] px-3 md:px-5"
      data-testid="dashboard-topbar"
    >
      <div className="md:hidden">
        <SidebarMobileSheet roles={roles} email={email} fullName={fullName} roleLabel={roleLabel} />
      </div>
      <Link
        prefetch={false}
        href="/dashboard"
        className="flex min-h-11 items-center font-[family-name:var(--serif)] text-[17px] font-semibold md:hidden"
      >
        Strummy
      </Link>
      {/* Both groups may shrink (`min-w-0`), so the bar is never wider than its
          column. When it was — the admin DB badge on a 320px phone, or beside
          the search on an 834px tablet — the page scrolled sideways, touch
          browsers zoomed it out to fit, and taps near the bottom of the screen
          (the AI chat's Send, the user form's Save) landed on whatever sat
          above them (2026-10-27 nightly, iPhone SE + iPad Pro). */}
      <div className="hidden min-w-0 flex-1 md:flex">
        {!isParent && <TopbarSearch canSearchStudents={isStaff} />}
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-3" data-testid="topbar-actions">
        {/* A switch between stacks, so it only exists where there are two. */}
        {isAdmin && hasLocalDb && (
          <DatabaseStatus variant="inline" hasLocalDb={hasLocalDb} className="min-w-0 shrink" />
        )}
        {hasMultipleRoles && (
          <div data-testid="topbar-role-switcher">
            <TopbarRoleSwitcher
              isAdmin={isAdmin}
              isTeacher={isTeacher}
              isStudent={isStudent}
              isParent={isParent}
            />
          </div>
        )}
        <TopbarActions canCreateLesson={isStaff} profileId={profileId} />
      </div>
    </header>
  );
}
