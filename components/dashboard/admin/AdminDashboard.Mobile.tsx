'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import type { PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPlatform } from '@/lib/services/admin-platform-queries';
import { cn } from '@/lib/utils';

import { PulseDot, StringWaves } from '../DashboardPrimitives';
import { adminCardClass, adminEyebrowClass } from './admin-card.styles';
import { AdminServicesCard } from './AdminDashboard.Services';
import { useHealthHeadline } from './useHealthHeadline';

type Metric = { v: string; l: string };

/** Compact pulse: three numbers over the string waves. */
const MobilePulse = ({ metrics }: { metrics: Metric[] }) => {
  const t = useTranslations('AdminDashboard.pulse');
  return (
    <section className={cn(adminCardClass, 'relative overflow-hidden rounded-2xl px-[18px] py-4')}>
      <StringWaves />
      <div className="relative">
        <div className="flex items-center gap-2">
          <PulseDot color="var(--success)" size={6} />
          <span className={cn(adminEyebrowClass, 'text-[var(--success)]')}>{t('title')}</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {metrics.map((m) => (
            <div
              key={m.l}
              className="border-l border-[var(--rule)] pl-2.5 first:border-l-0 first:pl-0"
            >
              <div className="font-serif text-[22px] font-medium">{m.v}</div>
              <div className={cn(adminEyebrowClass, 'mt-0.5')}>{m.l}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

/** Up to four quiet students, the longest silence in red. */
const MobileAtRisk = ({ platform }: { platform: AdminPlatform }) => {
  const t = useTranslations('AdminDashboard.atRisk');
  return (
    <section className={cn(adminCardClass, 'px-4 py-3.5')}>
      <div className={cn(adminEyebrowClass, 'mb-2 text-[var(--danger)]')}>
        {t('count', { count: platform.atRiskCount })}
      </div>
      {platform.atRisk.slice(0, 4).map((s) => {
        const days = s.daysQuiet ?? 0;
        return (
          <div
            key={s.id}
            className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-[var(--rule)] py-2 first:border-t"
          >
            <StudentInitials name={s.name} email={s.email} color={s.color} size={22} />
            <div className="min-w-0">
              <div className="truncate text-[12px] font-medium">{s.name ?? s.email}</div>
              <div className="text-[11px] text-[var(--ink-3)]">{t('noPractice', { days })}</div>
            </div>
            <span
              className={cn(
                'font-mono text-[11px]',
                days > 21 ? 'text-[var(--danger)]' : 'text-[var(--warn)]'
              )}
            >
              {t('days', { days })}
            </span>
          </div>
        );
      })}
    </section>
  );
};

/**
 * Phone top from the admin mobile mockup: the same verdict as the desktop greeting
 * (from the service checks), compact pulse, at-risk, services grid.
 */
export const AdminMobileTop = ({
  platform,
  totals,
  now,
}: {
  platform: AdminPlatform;
  totals: PlatformPulse;
  now: Date;
}) => {
  const t = useTranslations('AdminDashboard');
  const format = useFormatter();
  const { headline, tone } = useHealthHeadline();
  const { pulse } = platform;
  // Fixed zone: the server and the browser must print the same day.
  const date = format.dateTime(now, { month: 'short', day: 'numeric', timeZone: 'Europe/Warsaw' });
  const metrics = [
    { v: format.number(pulse.active30), l: t('pulse.active30') },
    { v: format.number(pulse.lessonsWeek), l: t('pulse.lessonsWeek') },
    { v: format.number(totals.totalSongs), l: t('pulse.songs') },
  ];
  return (
    <div className="mb-3 flex flex-col gap-3">
      <div className="px-1 pt-1">
        <ListPageHeader
          eyebrow={t('eyebrow', { date })}
          title={headline}
          titleClassName={tone === 'danger' ? 'text-[var(--danger)]' : undefined}
        />
      </div>
      <MobilePulse metrics={metrics} />
      {platform.atRisk.length > 0 && <MobileAtRisk platform={platform} />}
      <AdminServicesCard isCompact />
      <div className="mt-1.5 text-center font-mono text-[11px] uppercase tracking-[.1em] text-[var(--ink-4)]">
        {t('mobileSections')}
      </div>
    </div>
  );
};
