'use client';

import { Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';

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
    <ListPageHeader
      eyebrow={t('eyebrow', { date })}
      title={headline}
      titleClassName={tone === 'danger' ? 'text-[var(--danger)]' : undefined}
      subtitle={
        atRisk > 0 ? (
          <>
            {t('quietStudents')}{' '}
            <span className="text-[var(--danger)]">{format.number(atRisk)}</span>.
          </>
        ) : (
          t('nobodyQuiet')
        )
      }
      action={{ label: t('inviteUser'), href: '/dashboard/users/new', icon: Plus }}
    />
  );
};
