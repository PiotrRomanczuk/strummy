import type { User } from '@supabase/supabase-js';
import { useFormatter, useTranslations } from 'next-intl';

import { AccountCard } from './AuthAccount.Card';
import { lowerFirst, serverFields, type FieldValue } from './auth-account.helpers';

const COLUMNS =
  'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.35fr)] lg:items-baseline lg:gap-x-6';

const Value = ({ value }: { value: FieldValue }) => {
  const t = useTranslations('AuthAccount');
  const format = useFormatter();
  if (value.kind === 'flag') return value.isOn ? t('yes') : t('no');
  if (value.kind === 'text') return value.text;
  return format.dateTime(value.date, { dateStyle: 'medium', timeStyle: 'short' });
};

/** The rest of the server's answer: three columns on a computer, stacked on a phone. */
export const AccountServerFields = ({ account }: { account: User }) => {
  const t = useTranslations('AuthAccount');
  const { filled, empty } = serverFields(account);
  const labelOf = (name: string) => (t.has(`field.${name}`) ? t(`field.${name}`) : name);

  return (
    <AccountCard title={t('sectionOther')} aside={t('noSecrets')}>
      <dl className="m-0">
        {filled.map(({ path, name, value }) => (
          <div
            key={path}
            data-field={path}
            className={`border-t border-[var(--rule-2)] py-2.5 ${COLUMNS}`}
          >
            <dt className="max-lg:text-[13px] max-lg:text-[var(--ink-3)]">{labelOf(name)}</dt>
            <dd className="m-0 break-words">
              <Value value={value} />
            </dd>
            <dd className="m-0 font-mono text-xs break-all text-[var(--ink-3)]">{path}</dd>
          </div>
        ))}
      </dl>
      {empty.length > 0 && (
        <p className="m-0 border-t border-[var(--rule)] pt-3 text-[13px] text-[var(--ink-3)]">
          {t('emptyFields', { names: empty.map((name) => lowerFirst(labelOf(name))).join(', ') })}
        </p>
      )}
    </AccountCard>
  );
};
