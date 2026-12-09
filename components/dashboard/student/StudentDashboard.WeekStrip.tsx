import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { dateLocaleFor, type WeekStripDay } from './student-home.helpers';

type Props = { week: WeekStripDay[]; action?: ReactNode };

/** "This week": one segment per weekday (lit when practised, today ringed), a count and an action. */
export const StudentWeekStrip = ({ week, action }: Props) => {
  const t = useTranslations('StudentHome');
  const locale = dateLocaleFor(useLocale());
  const practised = week.filter((d) => d.minutes > 0).length;

  return (
    <div className="mt-4">
      <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] uppercase opacity-70">
        {t('thisWeek')}
      </div>
      <ul className="mt-1.5 flex list-none gap-1 p-0">
        {week.map((d) => {
          const day = new Date(`${d.date}T12:00:00`).toLocaleDateString(locale, {
            weekday: 'long',
          });
          const label = t('weekDayLabel', { day, minutes: d.minutes });
          return (
            <li
              key={d.date}
              aria-label={label}
              title={label}
              className={cn(
                'h-2 w-9 rounded-full',
                d.minutes > 0 ? 'bg-[var(--gold)]' : 'bg-current/20',
                d.isToday && 'outline-1 outline-offset-2 outline-current/60'
              )}
            />
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <span className="opacity-70">{t('weekPractised', { count: practised })}</span>
        {action}
      </div>
    </div>
  );
};
