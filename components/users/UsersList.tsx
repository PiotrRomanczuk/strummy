import { getLocale, getTranslations } from 'next-intl/server';

import type { UserListRow, UserListFilters } from '@/lib/services/users-list-queries';
import { UsersListHeader } from './UsersList.Header';
import { UsersListEmpty } from './UsersList.Empty';
import { UsersListFiltersForm } from './UsersList.FiltersForm';
import { UsersListTable } from './UsersList.Table';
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
    <div className="min-h-full bg-[var(--ivory)] px-8 pt-7 pb-16 text-[13px] leading-snug text-[var(--ink)] max-md:px-4 max-md:pt-5">
      <UsersListHeader
        title={isAdmin ? t('listTitle') : t('listTitleStudents')}
        count={rows.length}
        isAdmin={isAdmin}
      />

      <UsersListFiltersForm filters={filters} showRoleFilters={isAdmin} count={rows.length} />

      <div className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
        {rows.length === 0 ? (
          <UsersListEmpty hasFilters={hasAnyFilter(filters)} />
        ) : (
          <UsersListTable
            rows={rows}
            isAdmin={isAdmin}
            locale={locale}
            rolesFor={rolesFor}
            title={isAdmin ? t('listTitle') : t('listTitleStudents')}
            headers={headers}
          />
        )}
      </div>
    </div>
  );
};
