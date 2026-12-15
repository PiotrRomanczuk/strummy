import Link from 'next/link';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';
import { formatLessonClockShort } from './lesson-format.helpers';

// Design v2 dots, the same tones as the lessons list (design tokens, no Tailwind palette).
export const STATUS_DOT: Record<string, string> = {
  scheduled: 'bg-[var(--info)]',
  in_progress: 'bg-[var(--gold)]',
  completed: 'bg-[var(--success)]',
  cancelled: 'bg-[var(--ink-4)]',
};

/** A past lesson nobody has answered for: hollow gold ring, so it reads as "open". */
export const AWAITING_DOT = 'bg-transparent ring-[1.5px] ring-inset ring-[var(--gold)]';

/** Dot class for a lesson; unknown statuses read as scheduled. */
export const dotClass = (status: string, isAwaiting: boolean): string =>
  isAwaiting ? AWAITING_DOT : (STATUS_DOT[status.toLowerCase()] ?? STATUS_DOT.scheduled);

/** One lesson inside a month-grid cell (md and up). */
export const EventChip = ({
  lesson,
  showStudent,
  lessonFallback,
  isAwaiting = false,
  locale = 'en',
}: {
  lesson: LessonRow;
  showStudent: boolean;
  lessonFallback: string;
  isAwaiting?: boolean;
  /** Same clock as the lessons list: "4:34p" in English, "16:34" elsewhere (#3749). */
  locale?: string;
}) => {
  const label = showStudent
    ? (lesson.studentName ?? lesson.studentEmail ?? lessonFallback)
    : (lesson.title ?? lessonFallback);
  const time = formatLessonClockShort(lesson.scheduledAt, locale);
  const isCancelled = lesson.status.toLowerCase() === 'cancelled';
  return (
    <Link
      href={`/dashboard/lessons/${lesson.id}`}
      title={`${time} · ${label}`}
      data-testid="calendar-chip"
      className={cn(
        'flex items-center gap-[5px] truncate rounded-[5px] border border-[var(--rule-2)] bg-[var(--paper)] px-1.5 py-0.5 text-[11px] leading-[1.3] text-[var(--ink-2)] no-underline hover:border-[var(--gold-dim)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]',
        isCancelled && 'text-[var(--ink-4)] line-through'
      )}
    >
      <span
        data-testid="calendar-dot"
        className={cn('size-1.5 shrink-0 rounded-full', dotClass(lesson.status, isAwaiting))}
      />
      <span className="truncate">
        {time} {label}
      </span>
    </Link>
  );
};
