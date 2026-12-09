import { DataList, type DataListColumn } from '@/components/shared/DataList';
import type { UserListRow } from '@/lib/services/users-list-queries';

import { UsersListEmpty } from '../UsersList.Empty';
import { UsersListRow, usersTemplate } from './UsersListRow';

type Props = {
  rows: UserListRow[];
  isAdmin: boolean;
  locale: string;
  rolesFor: (r: UserListRow) => string;
  headers: string[];
  hasFilters: boolean;
};

/** The people table: `DataList` card, one row per person, the same shell as the songs list. */
export const UsersListTable = ({ rows, isAdmin, locale, rolesFor, headers, hasFilters }: Props) => {
  const columns: DataListColumn[] = headers.map((label) => ({ label }));
  return (
    <DataList
      columns={columns}
      template={usersTemplate(isAdmin)}
      dense
      empty={<UsersListEmpty hasFilters={hasFilters} />}
    >
      {rows.map((r) => (
        <UsersListRow
          key={r.id}
          row={r}
          rolesLabel={rolesFor(r)}
          locale={locale}
          isAdmin={isAdmin}
        />
      ))}
    </DataList>
  );
};
