import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import type { AccountProfile } from '@/lib/services/auth-account-queries';
import type { StatusTone } from '@/lib/utils/status-dictionary';

import { initialsFor } from '../users-list/users-list.helpers';
import { CopyJsonButton } from './AuthAccount.CopyJson';
import type { AccountState } from './auth-account.helpers';

type State = AccountState | 'no-account';

const TONE: Record<State, StatusTone> = {
  active: 'ok',
  'never-signed-in': 'info',
  invited: 'info',
  unconfirmed: 'gold',
  'no-account': 'gold',
  banned: 'danger',
  deleted: 'danger',
};

const Breadcrumb = ({ personHref, name }: { personHref: string; name: string }) => {
  const t = useTranslations('AuthAccount');
  const tA11y = useTranslations('A11y');
  return (
    <nav aria-label={tA11y('breadcrumb')} className="text-[13px] text-[var(--ink-3)]">
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
        <li className="flex gap-2">
          <Link href="/dashboard/users">{t('people')}</Link>
          <span aria-hidden="true">/</span>
        </li>
        <li className="flex min-w-0 gap-2">
          <Link href={personHref} className="truncate">
            {name}
          </Link>
          <span aria-hidden="true">/</span>
        </li>
        <li aria-current="page">{t('title')}</li>
      </ol>
    </nav>
  );
};

type Props = {
  profile: AccountProfile;
  /** Undefined when the auth server did not answer. */
  state?: State;
  /** The server's answer, for the copy button. */
  json?: string;
};

export const AccountHeader = ({ profile, state, json }: Props) => {
  const t = useTranslations('AuthAccount');
  const tRoles = useTranslations('Roles');
  const email = profile.email ?? profile.inviteEmail;
  const name = profile.fullName ?? email ?? profile.id;
  const personHref = `/dashboard/users/${profile.id}`;
  const roles = profile.roles.map((role) => tRoles(role)).join(', ') || tRoles('noRole');

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb personHref={personHref} name={name} />
      <ListPageHeader
        className="items-center"
        actionsClassName="max-md:w-full max-md:[&>*]:grow"
        leading={
          <span
            aria-hidden="true"
            className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[var(--gold-dim)] font-serif text-xl md:size-[60px] md:text-[22px]"
          >
            {initialsFor(profile.fullName, email)}
          </span>
        }
        title={name}
        titleClassName="text-[27px] md:text-[32px]"
        titleExtra={
          state && (
            <StatusBadge
              status={state}
              tone={TONE[state]}
              labelMap={{ [state]: t(`state.${state}`) }}
            />
          )
        }
        subtitle={<span className="break-words">{[email, roles].filter(Boolean).join(' · ')}</span>}
        extraActions={
          <>
            {json && <CopyJsonButton json={json} />}
            <Button asChild>
              <Link href={personHref}>{t('back')}</Link>
            </Button>
          </>
        }
      />
    </div>
  );
};
