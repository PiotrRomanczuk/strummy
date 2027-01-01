'use client';

import { useFormatter, useTranslations } from 'next-intl';

import type { PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPulse } from '@/lib/services/admin-platform-queries';
import { cn } from '@/lib/utils';

import { adminCardClass, adminDotClass, adminEyebrowClass } from './admin-card.styles';
import { useHealthHeadline } from './useHealthHeadline';

/** Week-over-week change: a percentage, or a plain count when there was nothing before. */
const delta = (curr: number, prev: number): { value: number; isPercent: boolean } | null => {
  if (prev === 0) return curr > 0 ? { value: curr, isPercent: false } : null;
  return { value: (curr - prev) / prev, isPercent: true };
};

type Props = { pulse: AdminPulse; totals: PlatformPulse };

/** "Platform pulse": services status, three big metrics, and a strip of platform totals. */
export const AdminPulseCard = ({ pulse, totals }: Props) => {
  const t = useTranslations('AdminDashboard.pulse');
  const format = useFormatter();
  const { summary, tone } = useHealthHeadline();
  const signed = (n: number) => format.number(n, { signDisplay: 'exceptZero' });
  const metrics = [
    {
      label: t('active30'),
      value: pulse.active30,
      delta: delta(pulse.active30, pulse.active30Prev),
    },
    {
      label: t('lessonsWeek'),
      value: pulse.lessonsWeek,
      delta: delta(pulse.lessonsWeek, pulse.lessonsWeekPrev),
    },
    { label: t('songs'), value: totals.totalSongs, delta: null },
  ];
  const strip = [
    { label: t('retention28'), value: pulse.retention28 == null ? '—' : `${pulse.retention28}%` },
    { label: t('new7d'), value: signed(pulse.newSignups7d) },
    { label: t('students'), value: format.number(totals.totalStudents) },
    { label: t('teachers'), value: format.number(totals.totalTeachers) },
  ];
  return (
    <section className={cn(adminCardClass, 'flex flex-col gap-4 p-5 md:p-6')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={adminEyebrowClass}>{t('title')}</div>
        <div className="flex items-center gap-2 text-[12px] text-[var(--ink-3)]">
          <span className={cn('size-2 rounded-full', adminDotClass[tone])} />
          {t(`services.${summary.kind}`, {
            count: summary.kind === 'attention' ? summary.count : 0,
          })}
        </div>
      </div>
      <div className="text-[13px] text-[var(--ink-3)]">
        {t('summary', { count: pulse.active30 })}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-[10px] bg-[var(--rule-2)] p-3">
            <div className={adminEyebrowClass}>{m.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-serif text-[28px] font-medium leading-none tracking-[-0.025em] md:text-[36px]">
                {format.number(m.value)}
              </span>
              {m.delta && (
                <span
                  className={cn(
                    'font-mono text-[11px]',
                    m.delta.value < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                  )}
                >
                  {m.delta.isPercent
                    ? format.number(m.delta.value, { style: 'percent', signDisplay: 'exceptZero' })
                    : signed(m.delta.value)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden grid-cols-2 border-y border-[var(--rule)] py-2 md:grid md:grid-cols-4">
        {strip.map((s) => (
          <div key={s.label} className="px-2 py-1 text-center">
            <div className="font-serif text-[22px] font-medium tracking-[-0.02em]">{s.value}</div>
            <div className="mt-0.5 font-mono text-[11px] uppercase tracking-[.12em] text-[var(--ink-3)]">
              {s.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
