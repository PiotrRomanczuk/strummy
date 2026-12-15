import Link from 'next/link';

import type { LessonRow } from '@/lib/services/lessons-queries';
import { lessonStatusLabel } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';

import { formatLessonClockShort } from './lesson-format.helpers';
import { isOverdue } from './lessons-list-groups.helpers';
import { LessonStatusBadge } from './LessonsList.RowCells';

type T = (key: string, values?: Record<string, string | number>) => string;

type Props = {
  lesson: LessonRow;
  showStudent: boolean;
  locale: string;
  now: Date;
  t: T;
};

/** One lesson card: time, title, who and how many songs, status; a tap opens the lesson. */
export const LessonMobileCard = ({ lesson: l, showStudent, locale, now, t }: Props) => {
  const person = showStudent
    ? (l.studentName ?? l.studentEmail ?? t('studentFallback'))
    : (l.teacherName ?? l.teacherEmail ?? t('teacherFallback'));
  const meta = `${person} · ${l.songCount} ${l.songCount === 1 ? t('song') : t('songs')}`;
  return (
    <Link
      prefetch={false}
      href={`/dashboard/lessons/${l.id}`}
      className="flex min-h-14 items-center gap-3 border-b border-[var(--rule-2)] px-3.5 py-3 text-[var(--ink)] no-underline last:border-b-0"
    >
      <span className="w-10 shrink-0 font-[family-name:var(--mono)] text-[12px] text-[var(--ink-3)]">
        {formatLessonClockShort(l.scheduledAt, locale)}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-[14px]',
            l.title ? 'font-semibold' : 'italic text-[var(--ink-4)]'
          )}
        >
          {l.title ?? t('untitledLesson')}
        </span>
        <span className="block truncate text-[12.5px] text-[var(--ink-4)]">{meta}</span>
      </span>
      <LessonStatusBadge
        status={l.status}
        label={lessonStatusLabel(l.status, t, l.scheduledAt, !showStudent)}
        isOverdue={isOverdue(l.status, l.scheduledAt, now)}
        isStudentView={!showStudent}
      />
    </Link>
  );
};
