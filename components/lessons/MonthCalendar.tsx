import { format } from 'date-fns';
import { getLocale, getTranslations } from 'next-intl/server';

import type { LessonRow } from '@/lib/services/lessons-queries';

import { MonthCalendarAgenda } from './MonthCalendar.Agenda';
import { MonthCalendarAwaitingBar } from './MonthCalendar.AwaitingBar';
import { MonthCalendarEmpty } from './MonthCalendar.Empty';
import { dayKey, groupByDay, MonthCalendarGrid } from './MonthCalendar.Grid';
import { MonthCalendarLegend } from './MonthCalendar.Legend';
import { MonthCalendarToolbar } from './MonthCalendar.Toolbar';
import { isAwaitingConfirmation } from './attendance/attendance.helpers';

type Props = {
  lessons: LessonRow[];
  /** Any date inside the month to render. */
  month: Date;
  now: Date;
  /** Teacher/admin: student names on chips, "to confirm" bar, "new lesson" in the empty state. */
  showStudent: boolean;
  /** Where the phone's "to confirm" bar leads (the attendance section). */
  attendanceHref?: string;
};

export async function MonthCalendar({
  lessons,
  month,
  now,
  showStudent,
  attendanceHref = '#odbyte-lekcje',
}: Props) {
  const [t, locale] = await Promise.all([getTranslations('Calendar'), getLocale()]);
  const byDay = groupByDay(lessons);
  const monthDays = [...byDay.entries()]
    .filter(([key]) => key.startsWith(format(month, 'yyyy-MM')))
    .sort(([a], [b]) => a.localeCompare(b));
  const awaitingCount = showStudent
    ? monthDays.flatMap(([, ls]) => ls).filter((l) => isAwaitingConfirmation(l, now)).length
    : 0;

  return (
    <section data-testid="month-calendar">
      <div className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
        <MonthCalendarToolbar
          month={month}
          locale={locale}
          labels={{
            prev: t('prevMonthAriaLabel'),
            today: t('todayLink'),
            next: t('nextMonthAriaLabel'),
          }}
        />
        <MonthCalendarGrid
          month={month}
          now={now}
          byDay={byDay}
          weekdays={t.raw('weekdays') as string[]}
          showStudent={showStudent}
          lessonFallback={t('lessonFallback')}
          locale={locale}
          moreLabel={(count) => t('moreCount', { count })}
        />
        <MonthCalendarLegend showAwaiting={showStudent} />
      </div>
      <MonthCalendarAwaitingBar count={awaitingCount} href={attendanceHref} />
      {monthDays.length === 0 ? (
        <MonthCalendarEmpty canCreate={showStudent} />
      ) : (
        <MonthCalendarAgenda days={monthDays} todayKey={dayKey(now)} showStudent={showStudent} />
      )}
    </section>
  );
}
