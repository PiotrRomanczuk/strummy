import { getTranslations } from 'next-intl/server';

import { DesignCard, DesignCardBody, DesignCardHeader } from '@/components/shared/DesignCard';
import type { PracticeDay } from '@/lib/services/assignment-detail-queries';
import { cn } from '@/lib/utils';

import { practiceDayWeekdays } from './practice-weekday.helpers';

/** "How you're doing / Practice log": seven daily bars + this week vs target. */
export const StudentPracticeLog = async ({
  days,
  dailyTarget,
  now = new Date(),
}: {
  days: PracticeDay[];
  dailyTarget: number | null;
  /** Today, the last bar; only a test passes it. */
  now?: Date;
}) => {
  const t = await getTranslations('Assignments');
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const peak = Math.max(20, ...days.map((d) => d.minutes));
  const weekdays = practiceDayWeekdays(days.length, now);
  return (
    <DesignCard>
      <DesignCardHeader eyebrow={t('studentPracticeEyebrow')} title={t('studentPracticeTitle')} />
      <DesignCardBody>
        <div className="mb-3.5 grid grid-cols-7 gap-1.5">
          {days.map((d, i) => (
            <div key={i}>
              <div className="flex h-[60px] flex-col-reverse">
                <div
                  className={cn(
                    'rounded-t-[3px]',
                    d.minutes === 0 ? 'min-h-0.5 bg-[var(--rule)]' : 'bg-[var(--gold-2)]'
                  )}
                  style={{ height: `${(d.minutes / peak) * 100}%` }}
                />
              </div>
              <div className="mt-1 text-center font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
                {t(`weekday${weekdays[i]}`)}
              </div>
              <div className="text-center font-[family-name:var(--mono)] text-[11px] font-medium text-[var(--ink-2)]">
                {d.minutes}m
              </div>
            </div>
          ))}
        </div>
        <div className="text-xs text-[var(--ink-3)]">
          <strong className="font-medium text-[var(--ink-2)]">{total}m</strong>{' '}
          {dailyTarget
            ? t('studentPracticeOfTarget', { target: dailyTarget * 7 })
            : t('studentPracticeThisWeek')}
        </div>
      </DesignCardBody>
    </DesignCard>
  );
};
