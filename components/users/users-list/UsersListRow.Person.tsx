import type { ReactNode } from 'react';

import { DataListTitle } from '@/components/shared/DataList';
import { cn } from '@/lib/utils';
import type { UserListRow } from '@/lib/services/users-list-queries';

import { ShadowBadge } from '../ShadowBadge';
import { initialsFor } from './users-list.helpers';

type Props = {
  row: UserListRow;
  name: string;
  /** Phone only (design v2 1d): the line under the name, in place of the e-mail. */
  phoneLine: ReactNode;
};

/**
 * Avatar, name and a second line. Desktop: serif name, "Nieodebrany" badge, e-mail.
 * Phone: sans name and the state / level · next lesson line; the badge is in that line.
 */
export const UsersListPerson = ({ row: r, name, phoneLine }: Props) => (
  <DataListTitle>
    <span className="flex min-w-0 items-center gap-3 not-italic">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--gold-tint)] to-[var(--gold-dim)] font-serif text-xs font-medium text-[var(--ink-2)] max-[860px]:font-[family-name:var(--sans)] max-[860px]:text-[10.5px] max-[860px]:font-semibold',
          !r.isActive && 'opacity-50'
        )}
      >
        {initialsFor(r.fullName, r.email)}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-[13.5px] font-medium max-[860px]:font-[family-name:var(--sans)] max-[860px]:text-[15px] max-[860px]:font-semibold">
          <span className="truncate">{name}</span>
          {r.isShadow && <ShadowBadge className="max-[860px]:hidden" />}
        </span>
        <span className="block truncate font-mono text-[11px] text-[var(--ink-4)] max-[860px]:hidden">
          {r.email}
        </span>
        <span className="mt-0.5 block font-[family-name:var(--sans)] text-[12.5px] text-[var(--ink-3)] min-[861px]:hidden">
          {phoneLine}
        </span>
      </span>
    </span>
  </DataListTitle>
);
