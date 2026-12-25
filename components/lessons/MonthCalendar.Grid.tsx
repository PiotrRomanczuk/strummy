import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import type { LessonRow } from '@/lib/services/lessons-queries';

import { MonthCalendarDay } from './MonthCalendar.Day';

export const dayKey = (d: Date): string => format(d, 'yyyy-MM-dd');

export const groupByDay = (lessons: LessonRow[]): Map<string, LessonRow[]> => {
  const map = new Map<string, LessonRow[]>();
  for (const l of lessons) {
    const key = dayKey(new Date(l.scheduledAt));
    const bucket = map.get(key);
    if (bucket) bucket.push(l);
    else map.set(key, [l]);
  }
  return map;
};

const WeekdayHeader = ({ weekdays }: { weekdays: string[] }) => (
  <div className="grid grid-cols-7 border-t border-[var(--rule)] bg-[var(--paper)]">
    {weekdays.map((w) => (
      <div
        key={w}
        className="px-0 py-2 text-center font-[family-name:var(--mono)] text-[10px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)] md:px-2.5 md:text-left"
      >
        <span aria-hidden="true" className="md:hidden">
          {w.charAt(0)}
        </span>
        <span className="max-md:sr-only">{w}</span>
      </div>
    ))}
  </div>
);

/** Weekday header (one letter on a phone) and the weeks of the month, Monday first. */
export const MonthCalendarGrid = ({
  month,
  now,
  byDay,
  weekdays,
  showStudent,
  lessonFallback,
  locale = 'en',
  moreLabel,
}: {
  month: Date;
  now: Date;
  byDay: Map<string, LessonRow[]>;
  weekdays: string[];
  showStudent: boolean;
  lessonFallback: string;
  /** App locale, for the chips' clock (#3749). */
  locale?: string;
  moreLabel: (count: number) => string;
}) => {
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  return (
    <>
      <WeekdayHeader weekdays={weekdays} />
      <div className="grid grid-cols-7 border-b border-[var(--rule-2)]">
        {days.map((day) => (
          <MonthCalendarDay
            key={day.toISOString()}
            day={day}
            lessons={byDay.get(dayKey(day)) ?? []}
            inMonth={isSameMonth(day, month)}
            isToday={isSameDay(day, now)}
            now={now}
            showStudent={showStudent}
            lessonFallback={lessonFallback}
            locale={locale}
            moreLabel={moreLabel}
          />
        ))}
      </div>
    </>
  );
};
