import type { User, UserIdentity } from '@supabase/supabase-js';
import { KeyRound, Mail } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { AccountCard } from './AuthAccount.Card';
import { providerName } from './auth-account.helpers';

const Method = ({ identity }: { identity: UserIdentity }) => {
  const t = useTranslations('AuthAccount');
  const format = useFormatter();
  const Icon = identity.provider === 'email' ? Mail : KeyRound;
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const address = identity.identity_data?.email;

  return (
    <li className="flex items-start gap-3.5">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--gold-tint)]"
      >
        <Icon className="size-5" strokeWidth={1.7} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <strong className="font-medium">{providerName(identity.provider, t('field.email'))}</strong>
        {typeof address === 'string' && (
          <span className="break-words text-[var(--ink-3)]">{address}</span>
        )}
        <span className="text-[13px] text-[var(--ink-3)]">
          {[
            identity.created_at && t('methodAdded', { date: day(identity.created_at) }),
            identity.last_sign_in_at && t('methodUsed', { date: day(identity.last_sign_in_at) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
    </li>
  );
};

/** How the person signs in, and the ids support work needs. */
export const AccountMethods = ({ account, profileId }: { account: User; profileId: string }) => {
  const t = useTranslations('AuthAccount');
  const identities = account.identities ?? [];
  const ids = [
    { label: t('idAccount'), id: account.id },
    { label: t('idProfile'), id: profileId },
    ...identities.map((identity) => ({
      label: t('idMethod', { provider: providerName(identity.provider, t('field.email')) }),
      id: identity.identity_id,
    })),
  ];

  return (
    <AccountCard title={t('sectionIdentities')}>
      {identities.length === 0 ? (
        <p className="m-0 text-[var(--ink-3)]">{t('noMethods')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {identities.map((identity) => (
            <Method key={identity.identity_id} identity={identity} />
          ))}
        </ul>
      )}
      <dl className="m-0 mt-auto grid gap-x-4 gap-y-2 border-t border-[var(--rule-2)] pt-3.5 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
        {ids.map(({ label, id }) => (
          <div key={label} className="contents">
            <dt className="text-[var(--ink-3)]">{label}</dt>
            <dd className="m-0 font-mono text-xs leading-5 break-all max-sm:-mt-1.5">{id}</dd>
          </div>
        ))}
      </dl>
    </AccountCard>
  );
};
