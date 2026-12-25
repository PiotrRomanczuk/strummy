import { format } from 'date-fns';

import type { LessonRow } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';

import { isAwaitingConfirmation } from './attendance/attendance.helpers';
import { dotClass, EventChip } from './MonthCalendar.EventChip';

export const MAX_CHIPS = 3;
export const MAX_DOTS = 4;

type Props = {
  day: Date;
  lessons: LessonRow[];
  inMonth: boolean;
  isToday: boolean;
  now: Date;
  showStudent: boolean;
  lessonFallback: string;
  locale?: string;
  moreLabel: (count: number) => string;
};

/** One day of the month grid: dots on a phone, up to three chips from md up. */
export const MonthCalendarDay = ({
  day,
  lessons,
  inMonth,
  isToday,
  now,
  showStudent,
  lessonFallback,
  locale = 'en',
  moreLabel,
}: Props) => {
  const awaiting = (l: LessonRow) => showStudent && isAwaitingConfirmation(l, now);
  const overflow = lessons.length - MAX_CHIPS;
  return (
    <div
      data-testid={isToday ? 'calendar-today' : undefined}
      className={cn(
        'flex min-h-[46px] min-w-0 flex-col items-center gap-[3px] border-l border-t border-[var(--rule-2)] px-0 py-1 md:min-h-[92px] md:items-stretch md:p-1.5 [&:nth-child(7n+1)]:border-l-0',
        isToday && 'bg-[var(--gold-tint)]'
      )}
    >
      <DayNumber day={day} isToday={isToday} inMonth={inMonth} />
      <div className="flex h-[5px] gap-0.5 md:hidden" aria-hidden="true">
        {lessons.slice(0, MAX_DOTS).map((l) => (
          <i
            key={l.id}
            data-testid="calendar-dot"
            className={cn('size-[5px] rounded-full', dotClass(l.status, awaiting(l)))}
          />
        ))}
      </div>
      <div className="hidden flex-col gap-[3px] md:flex">
        {lessons.slice(0, MAX_CHIPS).map((l) => (
          <EventChip
            key={l.id}
            lesson={l}
            showStudent={showStudent}
            lessonFallback={lessonFallback}
            locale={locale}
            isAwaiting={awaiting(l)}
          />
        ))}
        {overflow > 0 && (
          <span className="pl-1.5 text-[10.5px] text-[var(--ink-4)]">{moreLabel(overflow)}</span>
        )}
      </div>
    </div>
  );
};

const DayNumber = ({
  day,
  isToday,
  inMonth,
}: {
  day: Date;
  isToday: boolean;
  inMonth: boolean;
}) => (
  <b
    className={cn(
      'grid size-[22px] place-items-center rounded-full font-[family-name:var(--mono)] text-xs font-medium tabular-nums',
      isToday ? 'bg-[var(--ink)] text-[var(--card)]' : 'text-[var(--ink-3)]',
      !inMonth && !isToday && 'text-[var(--ink-4)] opacity-50'
    )}
  >
    {format(day, 'd')}
  </b>
);
