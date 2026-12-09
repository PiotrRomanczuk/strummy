'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { useHealthHeadline } from './useHealthHeadline';

/** The admin's one-line verdict on the platform, counted from the service checks. */
export const AdminGreeting = ({ now, atRisk }: { now: Date; atRisk: number }) => {
  const t = useTranslations('AdminDashboard');
  const format = useFormatter();
  const { headline, tone } = useHealthHeadline();
  const date = format.dateTime(now, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    // Fixed zone: the server and the browser must print the same day.
    timeZone: 'Europe/Warsaw',
  });
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="mb-1.5 font-mono text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('eyebrow', { date })}
        </div>
        <h1
          data-tone={tone}
          className="m-0 font-serif text-[26px] md:text-[36px] font-normal tracking-[-0.02em] text-[var(--ink)] data-[tone=danger]:text-[var(--danger)]"
        >
          {headline}
        </h1>
        <div className="mt-2 max-w-[580px] text-[14px] text-[var(--ink-3)]">
          {atRisk > 0 ? (
            <>
              {t('quietStudents')}{' '}
              <span className="text-[var(--danger)]">{format.number(atRisk)}</span>.
            </>
          ) : (
            t('nobodyQuiet')
          )}
        </div>
      </div>
      <Link
        href="/dashboard/users/new"
        className="inline-flex items-center gap-1.5 max-md:min-h-11 rounded-lg bg-[var(--ink)] px-3.5 py-2 text-[13px] font-medium text-[var(--paper)] no-underline focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
      >
        <Plus size={12} /> {t('inviteUser')}
      </Link>
    </div>
  );
};
