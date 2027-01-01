import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { getStatusEntry } from '@/lib/utils/status-dictionary';
import { formatLessonClockShort } from './lesson-format.helpers';

const shortDate = (key: string, locale: string): string =>
  new Date(`${key}T12:00:00`).toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

const AgendaRow = ({
  lesson,
  clock,
  name,
  statusLabels,
}: {
  lesson: LessonRow;
  clock: string;
  name: string;
  statusLabels: Record<string, string>;
}) => {
  const status = lesson.status.toLowerCase();
  return (
    <li className="border-t border-[var(--rule-2)] first:border-t-0">
      <Link
        href={`/dashboard/lessons/${lesson.id}`}
        className="flex min-h-11 items-center gap-3 px-3.5 py-2.5 text-[var(--ink)] no-underline"
      >
        <span className="w-10 shrink-0 font-[family-name:var(--mono)] text-xs text-[var(--ink-3)] tabular-nums">
          {clock}
        </span>
        <b className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</b>
        {statusLabels[status] && (
          <StatusBadge
            status={status}
            labelMap={statusLabels}
            entry={getStatusEntry('lesson', status.toUpperCase())}
          />
        )}
      </Link>
    </li>
  );
};

/**
 * Phone-only list under the month grid: this month's lessons, grouped by day.
 *
 * Seven columns of event chips do not fit 390 px — the grid shows dots and this
 * list carries the detail; from `md` up it is hidden and the chips show.
 */
export const MonthCalendarAgenda = async ({
  days,
  todayKey,
  showStudent,
}: {
  /** [yyyy-MM-dd, lessons] for days inside the month, in date order. */
  days: [string, LessonRow[]][];
  todayKey: string;
  showStudent: boolean;
}) => {
  const [t, locale] = await Promise.all([getTranslations('Calendar'), getLocale()]);
  const dateLocale = locale.startsWith('en') ? 'en-US' : locale;
  const statusLabels = {
    in_progress: t('legendInProgress'),
    completed: t('legendCompleted'),
    cancelled: t('legendCancelled'),
  };
  const dayLabel = (key: string) => {
    const text = shortDate(key, dateLocale);
    return key === todayKey ? `${t('agendaToday')} · ${text}` : text;
  };
  const clock = (iso: string) => formatLessonClockShort(iso, locale);
  const nameOf = (l: LessonRow) =>
    (showStudent ? (l.studentName ?? l.studentEmail) : l.title) ?? t('lessonFallback');

  return (
    <div className="md:hidden" data-testid="calendar-agenda">
      {days.map(([key, lessons]) => (
        <section key={key} className="mt-4">
          <h3 className="m-0 mb-2 font-[family-name:var(--mono)] text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]">
            {dayLabel(key)}
          </h3>
          <ul className="m-0 list-none overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-0">
            {lessons.map((l) => (
              <AgendaRow
                key={l.id}
                lesson={l}
                clock={clock(l.scheduledAt)}
                name={nameOf(l)}
                statusLabels={statusLabels}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
