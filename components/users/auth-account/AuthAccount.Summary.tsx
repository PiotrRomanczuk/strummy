import type { User } from '@supabase/supabase-js';
import { useFormatter, useTranslations } from 'next-intl';

import { providerName } from './auth-account.helpers';

type Fact = { label: string; value: string; detail: string };

/** The four answers an admin opens this page for. */
export const AccountSummary = ({ account, now }: { account: User; now: Date }) => {
  const t = useTranslations('AuthAccount');
  const format = useFormatter();
  const providers = [...new Set((account.identities ?? []).map((i) => i.provider))];
  const factors = (account.factors ?? []).filter((factor) => factor.status === 'verified');
  const signedInAt = account.last_sign_in_at ? new Date(account.last_sign_in_at) : null;
  const confirmedAt = account.email_confirmed_at ? new Date(account.email_confirmed_at) : null;

  const facts: Fact[] = [
    {
      label: t('field.last_sign_in_at'),
      value: signedInAt ? format.relativeTime(signedInAt, now) : t('never'),
      detail: signedInAt
        ? format.dateTime(signedInAt, { dateStyle: 'medium', timeStyle: 'short' })
        : t('neverDetail'),
    },
    {
      label: t('field.email'),
      value: confirmedAt ? t('confirmed') : t('notConfirmed'),
      detail: confirmedAt
        ? format.dateTime(confirmedAt, { dateStyle: 'medium' })
        : (account.email ?? t('empty')),
    },
    {
      label: t('sectionIdentities'),
      value: providers.map((name) => providerName(name, t('field.email'))).join(', ') || t('empty'),
      detail: t('methodCount', { count: providers.length }),
    },
    {
      label: t('sectionFactors'),
      value: factors.length > 0 ? t('factorOn') : t('empty'),
      detail:
        factors.map((factor) => factor.friendly_name ?? factor.factor_type).join(', ') ||
        t('factorOff'),
    },
  ];

  return (
    <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--rule)] lg:grid-cols-4">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="flex min-w-0 flex-col gap-0.5 bg-[var(--card)] px-4 py-3.5"
        >
          <dt className="text-[13px] text-[var(--ink-3)]">{fact.label}</dt>
          <dd className="m-0 text-[17px] font-medium break-words">{fact.value}</dd>
          <dd className="m-0 text-[13px] break-words text-[var(--ink-3)]">{fact.detail}</dd>
        </div>
      ))}
    </dl>
  );
};
