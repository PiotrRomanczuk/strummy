import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DataListCell, DataListRow } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { UserListRow } from '@/lib/services/users-list-queries';
import type { StatusTone } from '@/lib/utils/status-dictionary';

import { formatDate } from '../student-detail/student-detail.shared';
import { UsersListRowAction } from './UsersListRow.Action';
import { UsersListPerson } from './UsersListRow.Person';
import { UsersListPhoneLine } from './UsersListRow.PhoneLine';
import { accountStateFor, inviteAddressFor, type AccountState } from './users-list.helpers';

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
      mobileTrail={
        inviteTo || isAdmin ? undefined : (
          <ChevronRight aria-hidden="true" className="size-4 text-[var(--ink-4)]" />
        )
      }
    >
      <UsersListPerson
        row={r}
        name={name}
        phoneLine={
          <UsersListPhoneLine
            row={r}
            state={state}
            locale={locale}
            fallback={isAdmin ? rolesLabel : t('account.active')}
          />
        }
      />
      {isAdmin && (
        <DataListCell mono>
          <span className="uppercase tracking-[.08em]">{rolesLabel}</span>
        </DataListCell>
      )}
      <DataListCell>
        <AccountBadge state={state} />
      </DataListCell>
      <DataListCell mono>{formatDate(r.createdAt, locale)}</DataListCell>
      <UsersListRowAction
        userId={r.id}
        inviteTo={inviteTo}
        isShadow={r.isShadow}
        isAdmin={isAdmin}
      />
    </DataListRow>
  );
};
