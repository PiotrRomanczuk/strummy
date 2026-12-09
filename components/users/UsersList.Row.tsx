import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { UserListRow } from '@/lib/services/users-list-queries';
import { InlineInviteButton } from './InlineInviteButton';
import { ShadowBadge } from './ShadowBadge';
import { formatDate } from './student-detail.shared';
import {
  accountStateFor,
  initialsFor,
  inviteAddressFor,
  type AccountState,
} from './users-list.helpers';

export const ROW_GRID_ADMIN =
  'md:grid-cols-[minmax(0,1.8fr)_minmax(0,1.1fr)_minmax(0,1fr)_100px_150px]';
export const ROW_GRID_TEACHER = 'md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_100px_150px]';

const DOT: Record<AccountState, string> = {
  active: 'bg-[var(--success)]',
  invited: 'bg-[var(--gold)]',
  deactivated: 'bg-[var(--danger)]',
  none: 'bg-[var(--ink-4)]',
};

const AccountLabel = ({ state, className }: { state: AccountState; className?: string }) => {
  const t = useTranslations('Users');
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)} data-account={state}>
      <span aria-hidden="true" className={cn('size-[7px] rounded-full', DOT[state])} />
      {t(`account.${state}`)}
    </span>
  );
};

const UsersListRowPerson = ({ row: r, state }: { row: UserListRow; state: AccountState }) => {
  const t = useTranslations('Users');
  const name = r.fullName ?? r.email ?? t('listUnnamedFallback');
  return (
    <div role="cell" className="min-w-0">
      <Link
        href={`/dashboard/users/${r.id}`}
        className="flex min-w-0 items-center gap-3 text-inherit no-underline"
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--gold-tint)] to-[var(--gold-dim)] font-[family-name:var(--serif)] text-xs font-medium text-[var(--ink-2)]',
            !r.isActive && 'opacity-50'
          )}
        >
          {initialsFor(r.fullName, r.email)}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-[13.5px] font-medium">
            <span className="truncate">{name}</span>
            {r.isShadow && <ShadowBadge />}
          </span>
          <span className="block truncate font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)] max-md:hidden">
            {r.email}
          </span>
          <AccountLabel state={state} className="text-xs text-[var(--ink-3)] md:hidden" />
        </span>
      </Link>
    </div>
  );
};

type Props = {
  row: UserListRow;
  rolesLabel: string;
  locale: string;
  /** Admin sees the roles column and "Edytuj →". */
  isAdmin: boolean;
  gridClass: string;
};

/** One person: a table-like row on desktop, a card row on a phone (design v2 1a/1b/1d). */
export const UsersListRow = ({ row: r, rolesLabel, locale, isAdmin, gridClass }: Props) => {
  const t = useTranslations('Users');
  const state = accountStateFor(r);
  const inviteTo = inviteAddressFor(r);
  return (
    <div
      role="row"
      className={cn(
        'ui-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 border-b border-[var(--rule)] px-5 py-3.5 last:border-b-0 max-md:px-4 max-md:py-3',
        gridClass
      )}
    >
      <UsersListRowPerson row={r} state={state} />
      {isAdmin && (
        <span
          role="cell"
          className="truncate font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.08em] text-[var(--ink-3)] max-md:hidden"
        >
          {rolesLabel}
        </span>
      )}
      <span role="cell" className="text-[13px] text-[var(--ink-2)] max-md:hidden">
        <AccountLabel state={state} />
      </span>
      <span
        role="cell"
        className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)] max-md:hidden"
      >
        {formatDate(r.createdAt, locale)}
      </span>
      <span role="cell" className="flex justify-end text-right">
        {inviteTo ? (
          <InlineInviteButton userId={r.id} inviteEmail={inviteTo} isResend={!r.isShadow} />
        ) : isAdmin ? (
          <Link
            href={`/dashboard/users/${r.id}/edit`}
            className="inline-flex items-center font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.08em] text-[var(--gold-2)] no-underline max-md:min-h-11"
          >
            {t('listEditLink')}
          </Link>
        ) : (
          <ChevronRight aria-hidden="true" className="size-4 text-[var(--ink-4)]" />
        )}
      </span>
    </div>
  );
};
