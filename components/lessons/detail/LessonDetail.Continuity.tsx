import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { DesignCard, DesignCardHeader } from '@/components/shared/DesignCard';
import { cn } from '@/lib/utils';
import type { ContinuityLesson } from '@/lib/services/lesson-detail-queries';

import { formatLessonShortDate } from '../lesson-format.helpers';

/** Title, else the first 80 characters of the notes; a cancelled lesson says so. */
const summarise = (lesson: ContinuityLesson, t: (key: string) => string): string => {
  if (lesson.status.toUpperCase() === 'CANCELLED') return t('statusCancelled');
  if (lesson.title) return lesson.title;
  if (lesson.notes) {
    const trimmed = lesson.notes.trim().replace(/\s+/g, ' ');
    return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
  }
  return t('untitledLesson');
};

const ContinuityEntry = async ({ lesson }: { lesson: ContinuityLesson }) => {
  const t = await getTranslations('Lessons');
  const locale = await getLocale();
  const isCancelled = lesson.status.toUpperCase() === 'CANCELLED';
  return (
    <Link
      href={`/dashboard/lessons/${lesson.id}`}
      className={cn(
        'flex items-baseline gap-3 border-t border-[var(--rule-2)] px-6 py-3 text-[13.5px] no-underline hover:bg-[var(--rule-2)] max-md:min-h-11',
        isCancelled ? 'text-[var(--ink-4)]' : 'text-[var(--ink)]'
      )}
    >
      <span className="shrink-0 font-[family-name:var(--mono)] text-[12px] text-[var(--ink-3)]">
        #{lesson.lessonTeacherNumber ?? '—'} · {formatLessonShortDate(lesson.scheduledAt, locale)}
      </span>
      <span className="min-w-0 flex-1 truncate">{summarise(lesson, t)}</span>
    </Link>
  );
};

/** "Poprzednie lekcje z {imię}": the last three lessons with this student. */
export const LessonContinuityCard = async ({
  lessons,
  counterpartFirstName,
}: {
  lessons: ContinuityLesson[];
  counterpartFirstName: string;
}) => {
  const t = await getTranslations('Lessons');
  return (
    <DesignCard testId="lesson-continuity-card">
      <DesignCardHeader
        eyebrow={t('continuityEyebrow')}
        title={t('continuityTitle', { name: counterpartFirstName })}
      />
      {lessons.length === 0 ? (
        <p className="m-0 border-t border-[var(--rule-2)] px-6 py-3 text-[13px] text-[var(--ink-3)]">
          {t('noPreviousLessons', { name: counterpartFirstName })}
        </p>
      ) : (
        lessons.slice(0, 3).map((lesson) => <ContinuityEntry key={lesson.id} lesson={lesson} />)
      )}
      <div className="h-3" />
    </DesignCard>
  );
};
