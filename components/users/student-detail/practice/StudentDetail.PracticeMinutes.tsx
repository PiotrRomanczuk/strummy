'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { PracticeDay } from '@/lib/services/student-health.helpers';

import { weekOverWeek } from './student-detail-stats.helpers';
import { OvCard } from '../overview/StudentDetail.OverviewCard';

/** Fourteen bars, oldest first; the last seven (this week) are solid. Height is data, so it is the one inline style. */
const Bars = ({ days, isAtRisk }: { days: PracticeDay[]; isAtRisk: boolean }) => {
  const max = Math.max(1, ...days.map((d) => d.minutes));
  const firstOfThisWeek = days.length - 7;
  const recentBar = isAtRisk ? 'bg-[var(--danger)]' : 'bg-[var(--gold)]';
  return (
    <div className="mt-4 flex h-14 items-end gap-1" aria-hidden="true">
      {days.map((d, i) => (
        <i
          key={d.date}
          className={cn(
            'min-h-[2px] flex-1 rounded-t-sm',
            i >= firstOfThisWeek ? recentBar : 'bg-[var(--gold-dim)]'
          )}
          style={{ height: `${Math.round((d.minutes / max) * 100)}%` }}
        />
      ))}
    </div>
  );
};

/** "Practice minutes": 14 daily bars (this week solid), this week's total, change vs the week before. */
export const StudentPracticeMinutes = ({
  days,
  isAtRisk,
}: {
  days: PracticeDay[];
  isAtRisk: boolean;
}) => {
  const t = useTranslations('Users');
  const { thisWeek, deltaPct } = weekOverWeek(days);
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const isDown = deltaPct != null && deltaPct < 0;
  return (
    <OvCard testId="student-practice-minutes" className="p-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-[family-name:var(--serif)] text-lg font-medium text-[var(--ink)]">
            {t('detailPracticeMinutes')}
          </h3>
          <p className="text-[13px] text-[var(--ink-3)]">{t('detailPracticeLast14')}</p>
        </div>
        <div className="text-right">
          <span
            className={cn(
              'font-[family-name:var(--serif)] text-[22px] leading-none',
              isAtRisk ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
            )}
          >
            {thisWeek}
          </span>{' '}
          <span className="text-[13px] text-[var(--ink-3)]">{t('detailMinThisWeek')}</span>
          {deltaPct != null && (
            <p
              className={cn(
                'text-[13px]',
                isDown ? 'text-[var(--danger)]' : 'text-[var(--success)]'
              )}
            >
              {t('detailVsPrior', { pct: `${deltaPct > 0 ? '+' : ''}${deltaPct}%` })}
            </p>
          )}
        </div>
      </div>
      <Bars days={sorted} isAtRisk={isAtRisk} />
    </OvCard>
  );
};
