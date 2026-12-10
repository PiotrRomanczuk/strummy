import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';
import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';

import {
  formatClock,
  formatHourLabel,
  minutesIntoDay,
  nextLessonIndex,
  summariseActiveLessons,
  totalMinutesLabel,
} from '../teacher-format.helpers';
import { TeacherDaySpineLesson } from './TeacherDaySpineLesson';

// Design v2 window 9:00–20:00; it stretches to fit any lesson outside it.
const DEFAULT_START_HOUR = 9;
const DEFAULT_END_HOUR = 20;
const HOUR_PX = 56;
const DEFAULT_LESSON_MINUTES = 45;

type Props = {
  lessons: DayLesson[];
  now: Date;
};

/** "Dzisiejszy plan": the day as an hour axis with lesson blocks and a "TERAZ" marker. */
export const TeacherDaySpine = async ({ lessons, now }: Props) => {
  const [t, locale] = await Promise.all([getTranslations('TeacherHome'), getLocale()]);
  const starts = lessons.map((l) => minutesIntoDay(l.scheduledAt));
  const ends = lessons.map((l, i) => starts[i] + (l.durationMinutes ?? DEFAULT_LESSON_MINUTES));
  const startHour = Math.min(DEFAULT_START_HOUR, ...starts.map((m) => Math.floor(m / 60)));
  const endHour = Math.min(24, Math.max(DEFAULT_END_HOUR, ...ends.map((m) => Math.ceil(m / 60))));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNowMarker = nowMinutes >= startHour * 60 && nowMinutes < endHour * 60;
  const nowTop = ((nowMinutes - startHour * 60) / 60) * HOUR_PX;
  const nextIdx = nextLessonIndex(lessons, now);
  const stats = summariseActiveLessons(lessons);

  return (
    <section className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)] shadow-[var(--shadow-sm)]">
      <div className="flex items-start justify-between gap-3 px-[18px] pb-2 pt-4">
        <div>
          <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-normal">
            {t('todaysSchedule')}
          </h2>
          <div className="text-[12.5px] text-[var(--ink-3)]">
            {stats.count === 0
              ? t('nothingBooked')
              : `${t('lessonCount', { count: stats.count })} · ${t('spineTeaching', {
                  total: totalMinutesLabel(stats.totalMinutes),
                })}`}
          </div>
        </div>
        <Link
          prefetch={false}
          href="/dashboard/calendar"
          className="whitespace-nowrap text-[13px] font-medium text-[var(--gold-ink)] no-underline hover:underline"
        >
          {t('openCalendar')}
        </Link>
      </div>

      {lessons.length === 0 ? (
        <EmptyState
          variant="table-cell"
          title={t('noLessonsEmptyTitle')}
          description={t('emptyScheduleHint')}
          action={{ label: `+ ${t('newLesson')}`, href: '/dashboard/lessons/new' }}
        />
      ) : (
        <div className="relative px-[18px] pb-3.5 pt-1.5">
          {hours.map((hour) => (
            <div key={hour} className="grid h-14 grid-cols-[44px_minmax(0,1fr)]">
              <div className="border-t border-[var(--rule-2)] pt-0.5 font-[family-name:var(--mono)] text-[10.5px] text-[var(--ink-4)]">
                {formatHourLabel(hour, locale)}
              </div>
              <div className="border-t border-[var(--rule-2)]" />
            </div>
          ))}
          {/* Blocks and marker share one overlay whose origin is the first hour line. */}
          <div className="absolute inset-y-1.5 left-[62px] right-[18px]">
            {lessons.map((l, idx) => (
              <TeacherDaySpineLesson
                key={l.id}
                lesson={l}
                top={((minutesIntoDay(l.scheduledAt) - startHour * 60) / 60) * HOUR_PX + 4}
                durationMinutes={l.durationMinutes ?? DEFAULT_LESSON_MINUTES}
                hourPx={HOUR_PX}
                isNext={idx === nextIdx}
              />
            ))}
            {showNowMarker && (
              <div
                data-testid="spine-now"
                className="absolute inset-x-0 z-[2] h-0 border-t-[1.5px] border-[var(--danger)]"
                style={{ top: nowTop }}
              >
                <span className="absolute -top-[9px] right-0 bg-[var(--card)] px-1 font-[family-name:var(--mono)] text-[9.5px] font-semibold tracking-[.1em] text-[var(--danger)]">
                  {t('nowMarker')} {formatClock(now.toISOString(), locale)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
