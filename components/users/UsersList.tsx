import { getLocale, getTranslations } from 'next-intl/server';

import type { UserListRow, UserListFilters } from '@/lib/services/users-list-queries';
import { UsersListHeader } from './UsersList.Header';
import { UsersListFilters } from './users-list/UsersListFilters';
import { UsersListTable } from './users-list/UsersListTable';
import { hasAnyFilter } from './users-list.helpers';

type Props = {
  rows: UserListRow[];
  filters: UserListFilters;
  /** Admin sees "Osoby", the roles column, "Edytuj →" and the teacher invite; a teacher sees "Uczniowie". */
  isAdmin?: boolean;
};

export const UsersList = async ({ rows, filters, isAdmin = false }: Props) => {
  const [t, tRoles, locale] = await Promise.all([
    getTranslations('Users'),
    getTranslations('Roles'),
    getLocale(),
  ]);

  const rolesFor = (r: UserListRow): string =>
    [
      r.isAdmin && tRoles('admin'),
      r.isTeacher && tRoles('teacher'),
      r.isStudent && tRoles('student'),
    ]
      .filter(Boolean)
      .join(' · ') || tRoles('noRole');

  const headers = [
    isAdmin ? t('colPersonAdmin') : t('colPerson'),
    ...(isAdmin ? [t('colRoles')] : []),
    t('colAccount'),
    t('colAdded'),
    '',
  ];

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pt-5 pb-16 text-[13px] leading-[1.4] text-[var(--ink)] md:px-8 md:pt-7">
      <UsersListHeader
        title={isAdmin ? t('listTitle') : t('listTitleStudents')}
        count={rows.length}
        isAdmin={isAdmin}
      />
      <UsersListFilters filters={filters} showRoleFilters={isAdmin} count={rows.length} />
      <UsersListTable
        rows={rows}
        isAdmin={isAdmin}
        locale={locale}
        rolesFor={rolesFor}
        headers={headers}
        hasFilters={hasAnyFilter(filters)}
      />
    </div>
  );
};
