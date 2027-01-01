import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { DesignCard, DesignCardHeader } from '@/components/shared/DesignCard';
import { isModuleEnabled } from '@/lib/config/modules';
import { cn } from '@/lib/utils';
import type { LessonAssignment } from '@/lib/services/lesson-detail-queries';

import { formatLessonShortDate } from '../lesson-format.helpers';
import { LessonQuickAssignAll } from './LessonDetail.QuickAssignAll';

const ADD_LINK = 'text-[12.5px] text-[var(--gold-ink)] hover:underline max-md:py-3';

/** "+ Dodaj": new assignment on this lesson, for its student (desktop card and phone section). */
export const LessonAddAssignmentLink = async ({ lessonId }: { lessonId?: string }) => {
  if (!isModuleEnabled('assignments')) return null;
  const t = await getTranslations('Lessons');
  return (
    <Link
      // The form takes the student from the lesson, so the teacher isn't asked to
      // re-pick them, and the homework stays listed on this lesson.
      href={
        lessonId
          ? `/dashboard/assignments/new?lessonId=${encodeURIComponent(lessonId)}`
          : '/dashboard/assignments/new'
      }
      className={ADD_LINK}
    >
      {t('addLink')}
    </Link>
  );
};

const AssignmentEntry = async ({ item }: { item: LessonAssignment }) => {
  const t = await getTranslations('Lessons');
  const locale = await getLocale();
  const isDone = item.status === 'completed';
  return (
    <div className="flex items-start gap-3 border-t border-[var(--rule-2)] px-6 py-3 text-[13.5px]">
      <span
        className={cn(
          'mt-0.5 grid size-4 shrink-0 place-items-center rounded-[4px] border-[1.5px] border-[var(--rule)] text-[11px]',
          isDone ? 'bg-[var(--success)] text-[var(--card)]' : 'bg-[var(--card)]'
        )}
        aria-hidden="true"
      >
        {isDone ? '✓' : ''}
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/dashboard/assignments/${item.id}`}
          className={cn(
            'block leading-[1.4] hover:underline max-md:py-3',
            isDone ? 'text-[var(--ink-4)] line-through' : 'text-[var(--gold-ink)]'
          )}
        >
          {item.title}
          {isDone && <span className="sr-only"> ({t('assignmentCompleted')})</span>}
        </Link>
        {item.dueDate && (
          <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
            {t('dueDate', { date: formatLessonShortDate(item.dueDate, locale) })}
          </div>
        )}
      </div>
    </div>
  );
};

/** "Zadania · n": homework of this lesson, add link, quick-assign of its songs. */
export const LessonAssignmentsCard = async ({
  assignments,
  canEdit,
  studentId,
  lessonId,
  songs = [],
}: {
  assignments: LessonAssignment[];
  canEdit: boolean;
  studentId?: string;
  lessonId?: string;
  /** This lesson's songs — the quick-assign button turns them into homework. */
  songs?: { id: string; title: string }[];
}) => {
  const t = await getTranslations('Lessons');
  const canQuickAssign = canEdit && lessonId && studentId && songs.length > 0;
  return (
    <DesignCard testId="lesson-assignments-card">
      <DesignCardHeader
        eyebrow={t('homeworkEyebrow')}
        title={t('assignmentsTitle', { count: assignments.length })}
        action={canEdit ? <LessonAddAssignmentLink lessonId={lessonId} /> : undefined}
      />
      {assignments.length === 0 ? (
        <p className="m-0 border-t border-[var(--rule-2)] px-6 py-3 text-[13px] text-[var(--ink-3)]">
          {t('noHomework')}
        </p>
      ) : (
        assignments.map((item) => <AssignmentEntry key={item.id} item={item} />)
      )}
      {canQuickAssign ? (
        <LessonQuickAssignAll lessonId={lessonId} studentId={studentId} songs={songs} />
      ) : (
        <div className="h-3" />
      )}
    </DesignCard>
  );
};
