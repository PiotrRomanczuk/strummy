import type { User } from '@supabase/supabase-js';
import { useFormatter, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { AccountCard } from './AuthAccount.Card';
import { accountTimeline, lowerFirst } from './auth-account.helpers';

export const AccountTimeline = ({ account }: { account: User }) => {
  const t = useTranslations('AuthAccount');
  const format = useFormatter();
  const { events, absent } = accountTimeline(account);

  return (
    <AccountCard title={t('sectionTimeline')}>
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        {events.map(({ name, date }, index) => (
          <li
            key={name}
            data-event={name}
            className="grid grid-cols-[10px_minmax(0,1fr)] items-baseline gap-x-3 sm:grid-cols-[10px_minmax(0,1fr)_auto]"
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-2.5 rounded-full',
                index === 0 ? 'bg-[var(--gold)]' : 'bg-[var(--ink-5)]'
              )}
            />
            <span className={cn(index === 0 && 'font-medium')}>{t(`event.${name}`)}</span>
            <time
              dateTime={date.toISOString()}
              className="text-[var(--ink-3)] max-sm:col-start-2 max-sm:text-[13px]"
            >
              {format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>
        ))}
      </ol>
      {absent.length > 0 && (
        <p className="m-0 mt-auto border-t border-[var(--rule-2)] pt-3 text-[13px] text-[var(--ink-3)]">
          {t('timelineAbsent', {
            names: absent.map((name) => lowerFirst(t(`event.${name}`))).join(', '),
          })}
        </p>
      )}
    </AccountCard>
  );
};
