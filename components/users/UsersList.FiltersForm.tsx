'use client';

import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';

import type { UserListFilters } from '@/lib/services/users-list-queries';
import { UsersListTabs } from './UsersList.Tabs';
import { usersListHref } from './users-list.helpers';

const CONTROL =
  'h-9 rounded-md border border-[var(--rule)] bg-[var(--card)] px-3 text-[13px] text-[var(--ink)] outline-none focus-visible:border-[var(--gold)] max-md:h-11 max-md:text-base';

type Props = {
  filters: UserListFilters;
  /** Role list and the "Nieaktywni" tab are admin-only: a teacher's list holds only their students. */
  showRoleFilters?: boolean;
  /** Rows on screen, shown on the open tab. */
  count?: number;
};

/** Search + role (admin) + status tabs on one line. Search debounces, the rest navigate. */
export const UsersListFiltersForm = ({ filters, showRoleFilters = true, count = 0 }: Props) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applySearch = (search: string | undefined) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      router.replace(usersListHref({ ...filters, search }), { scroll: false });
    }, 350);
  };

  const applyRole = (role: string | undefined) =>
    // Picking a role leaves the "unclaimed" tab: that tab is `role=shadow`.
    router.push(usersListHref({ ...filters, role }), { scroll: false });

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      className="mb-4 flex flex-wrap items-center gap-2.5 max-md:flex-col max-md:items-stretch"
    >
      <input
        name="search"
        type="search"
        defaultValue={filters.search ?? ''}
        placeholder={t('filterSearchPlaceholder')}
        aria-label={t('filterSearchAriaLabel')}
        onChange={(e) => applySearch(e.target.value.trim() || undefined)}
        className={`${CONTROL} w-[300px] max-md:w-full`}
      />
      {showRoleFilters && (
        <select
          name="role"
          aria-label={t('filterRoleAriaLabel')}
          key={filters.role ?? ''}
          defaultValue={filters.role === 'shadow' ? '' : (filters.role ?? '')}
          onChange={(e) => applyRole(e.target.value || undefined)}
          className={`${CONTROL} w-[190px] max-md:w-full`}
        >
          <option value="">{t('filterAllRolesOption')}</option>
          <option value="student">{t('filterStudentsOption')}</option>
          <option value="teacher">{t('filterTeachersOption')}</option>
          <option value="admin">{t('filterAdminsOption')}</option>
        </select>
      )}
      <UsersListTabs filters={filters} isAdmin={showRoleFilters} count={count} />
    </form>
  );
};
