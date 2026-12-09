import Link from 'next/link';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { FALLBACK_DOT_CLASS, MAX_SONG_DOTS, SONG_DOT_CLASS } from './lessons-list.constants';

type T = (key: string) => string;

/** "#26  Barré F — pierwsze podejście" over the first line of the lesson notes. */
export const LessonRowTitle = ({
  number,
  title,
  notes,
  t,
}: {
  number: number;
  title: string | null;
  notes: string | null;
  t: T;
}) => (
  <div className="min-w-0">
    <div className="flex items-baseline gap-1.5">
      <span className="shrink-0 font-[family-name:var(--mono)] text-[10.5px] font-medium text-[var(--ink-4)]">
        #{number}
      </span>
      <span
        className={cn(
          'truncate text-[13.5px]',
          title ? 'font-semibold text-[var(--ink)]' : 'italic text-[var(--ink-4)]'
        )}
      >
        {title ?? t('untitledLesson')}
      </span>
    </div>
    {notes && (
      <div className="ui-datalist-desktop mt-0.5 truncate text-[12px] text-[var(--ink-4)]">
        {notes.split('\n')[0]}
      </div>
    )}
  </div>
);

/** Date cell: "9 gru" over "śr" (and "· dziś" for today's lessons). */
export const LessonRowDate = ({
  day,
  weekday,
  isToday,
  todayLabel,
}: {
  day: string;
  weekday: string;
  isToday: boolean;
  todayLabel: string;
}) => (
  <div className="ui-datalist-desktop font-[family-name:var(--mono)] text-[12px] font-medium leading-snug text-[var(--ink-2)]">
    {day}
    <small className="block text-[10.5px] font-normal text-[var(--ink-4)]">
      {isToday ? `${weekday} · ${todayLabel}` : weekday}
    </small>
  </div>
);

/** Student or teacher name, one plain cell. */
export const PersonCell = ({ name }: { name: string }) => (
  <div className="ui-datalist-desktop min-w-0 truncate text-[13px] text-[var(--ink-2)]">{name}</div>
);

/** "2 ••" — count plus one progress dot per song (first four). */
export const LessonRowSongs = ({
  count,
  statuses,
  t,
}: {
  count: number;
  statuses: string[];
  t: T;
}) => (
  <span
    className={cn(
      'flex items-center font-[family-name:var(--mono)] text-[12px]',
      count === 0 ? 'text-[var(--ink-4)]' : 'text-[var(--ink-2)]'
    )}
  >
    {count}
    <span className="sr-only">{count === 1 ? t('song') : t('songs')}</span>
    {count > 0 && (
      <span className="ml-1.5 inline-flex gap-[3px]" aria-hidden="true">
        {statuses.slice(0, MAX_SONG_DOTS).map((status, i) => (
          <i
            key={i}
            className={cn('size-1.5 rounded-full', SONG_DOT_CLASS[status] ?? FALLBACK_DOT_CLASS)}
          />
        ))}
      </span>
    )}
  </span>
);

/** Status badge: the dictionary tone, or the "overdue" / "awaiting" derived look. */
export const LessonStatusBadge = ({
  status,
  label,
  isOverdue,
  isStudentView,
}: {
  status: string;
  label: string;
  isOverdue: boolean;
  isStudentView: boolean;
}) => {
  const entry = isOverdue
    ? getStatusEntry('lessonDerived', isStudentView ? 'awaiting_confirmation' : 'overdue')
    : getStatusEntry('lesson', status.toUpperCase());
  return <StatusBadge status={status} entry={entry} labelMap={{ [status]: label }} />;
};

/**
 * Status cell: the badge, plus "Potwierdź →" on a lesson nobody confirmed
 * (teacher only, it leads to the lesson page). The link sits above the row's
 * stretched link, so it needs its own pointer events.
 */
export const LessonRowStatus = ({
  status,
  label,
  isOverdue,
  isStudentView,
  confirmHref,
  confirmLabel,
}: {
  status: string;
  label: string;
  isOverdue: boolean;
  isStudentView: boolean;
  confirmHref: string;
  confirmLabel: string;
}) => (
  <div className="ui-datalist-desktop flex flex-wrap items-center gap-x-2.5 gap-y-1">
    <LessonStatusBadge
      status={status}
      label={label}
      isOverdue={isOverdue}
      isStudentView={isStudentView}
    />
    {isOverdue && !isStudentView && (
      <Link
        href={confirmHref}
        className="pointer-events-auto relative text-[12.5px] font-medium text-[var(--gold-ink)] no-underline hover:underline focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
      >
        {confirmLabel}
      </Link>
    )}
  </div>
);
