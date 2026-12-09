import type { UserListRow } from '@/lib/services/users-list-queries';
import { ROW_GRID_ADMIN, ROW_GRID_TEACHER, UsersListRow } from './UsersList.Row';

type Props = {
  rows: UserListRow[];
  isAdmin: boolean;
  locale: string;
  rolesFor: (r: UserListRow) => string;
  title: string;
  headers: string[];
};

/** Column headers (desktop only) and one row per person. */
export const UsersListTable = ({ rows, isAdmin, locale, rolesFor, title, headers }: Props) => {
  const gridClass = isAdmin ? ROW_GRID_ADMIN : ROW_GRID_TEACHER;
  return (
    <div role="table" aria-label={title}>
      <div
        role="row"
        className={`grid gap-3.5 border-b border-[var(--rule)] px-5 py-2.5 max-md:hidden ${gridClass}`}
      >
        {headers.map((h, i) => (
          <span
            key={i}
            role="columnheader"
            className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.1em] text-[var(--ink-4)]"
          >
            {h}
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <UsersListRow
          key={r.id}
          row={r}
          rolesLabel={rolesFor(r)}
          locale={locale}
          isAdmin={isAdmin}
          gridClass={gridClass}
        />
      ))}
    </div>
  );
};
