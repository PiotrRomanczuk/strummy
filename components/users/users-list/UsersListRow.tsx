import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  DataListActionCell,
  DataListCell,
  DataListRow,
  DataListTitle,
} from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { UserListRow } from '@/lib/services/users-list-queries';
import type { StatusTone } from '@/lib/utils/status-dictionary';

import { InlineInviteButton } from '../InlineInviteButton';
import { ShadowBadge } from '../ShadowBadge';
import { formatDate } from '../student-detail/student-detail.shared';
import {
  accountStateFor,
  initialsFor,
  inviteAddressFor,
  type AccountState,
} from './users-list.helpers';

export const usersTemplate = (isAdmin: boolean): string =>
  isAdmin
    ? 'minmax(0,1.8fr) minmax(0,1.1fr) minmax(0,1fr) 100px 150px'
    : 'minmax(0,1.8fr) minmax(0,1fr) 100px 150px';

const TONE: Record<AccountState, StatusTone> = {
  active: 'ok',
  invited: 'info',
  none: 'gold',
  deactivated: 'danger',
};

const AccountBadge = ({ state }: { state: AccountState }) => {
  const t = useTranslations('Users');
  return (
    <span data-account={state}>
      <StatusBadge
        status={state}
        tone={TONE[state]}
        labelMap={{ [state]: t(`account.${state}`) }}
      />
    </span>
  );
};

const PersonCell = ({ row: r, name }: { row: UserListRow; name: string }) => (
  <DataListTitle>
    <span className="flex min-w-0 items-center gap-3 not-italic max-md:whitespace-normal">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--gold-tint)] to-[var(--gold-dim)] font-serif text-xs font-medium text-[var(--ink-2)]',
          !r.isActive && 'opacity-50'
        )}
      >
        {initialsFor(r.fullName, r.email)}
      </span>
      <span className="min-w-0">
        {/* On a phone the badge and the action share the line: the name wraps instead of being cut to a few letters. */}
        <span className="flex items-center gap-2 text-[13.5px] font-medium max-md:flex-wrap max-md:gap-y-1">
          <span className="max-md:[overflow-wrap:anywhere] md:truncate">{name}</span>
          {r.isShadow && <ShadowBadge />}
        </span>
        <span className="block truncate font-mono text-[11px] text-[var(--ink-4)] max-md:hidden">
          {r.email}
        </span>
      </span>
    </span>
  </DataListTitle>
);

type Props = {
  row: UserListRow;
  rolesLabel: string;
  locale: string;
  /** Admin sees the roles column and "Edytuj →". */
  isAdmin: boolean;
};

/** One person as a `DataList` row: the whole row opens the person, the invite / edit control sits above it. */
export const UsersListRow = ({ row: r, rolesLabel, locale, isAdmin }: Props) => {
  const t = useTranslations('Users');
  const state = accountStateFor(r);
  const inviteTo = inviteAddressFor(r);
  const name = r.fullName ?? r.email ?? t('listUnnamedFallback');

  return (
    <DataListRow
      template={usersTemplate(isAdmin)}
      href={`/dashboard/users/${r.id}`}
      label={name}
      mobileSplit
      mobileMeta={
        <span className="flex flex-wrap items-center gap-2">
          <AccountBadge state={state} />
          {r.email && (
            <span className="truncate font-mono text-[11px] text-[var(--ink-4)]">{r.email}</span>
          )}
        </span>
      }
    >
      <PersonCell row={r} name={name} />
      {isAdmin && (
        <DataListCell mono>
          <span className="uppercase tracking-[.08em]">{rolesLabel}</span>
        </DataListCell>
      )}
      <DataListCell>
        <AccountBadge state={state} />
      </DataListCell>
      <DataListCell mono>{formatDate(r.createdAt, locale)}</DataListCell>
      {inviteTo || isAdmin ? (
        <DataListActionCell>
          {inviteTo ? (
            <InlineInviteButton userId={r.id} inviteEmail={inviteTo} isResend={!r.isShadow} />
          ) : (
            <Button variant="link" size="sm" asChild>
              <Link href={`/dashboard/users/${r.id}/edit`}>{t('listEditLink')}</Link>
            </Button>
          )}
        </DataListActionCell>
      ) : (
        <DataListCell align="right">
          <ChevronRight aria-hidden="true" className="ml-auto size-4 text-[var(--ink-4)]" />
        </DataListCell>
      )}
    </DataListRow>
  );
};
