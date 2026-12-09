import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import type { LessonDetail } from '@/lib/services/lesson-detail-queries';
import { lessonMono } from './lesson-detail.styles';

/** Building blocks of the phone lesson detail (LessonDetail.Mobile.tsx). */

export const mobileMono = `${lessonMono} text-[11px] text-[var(--ink-4)]`;

export const mobileCardClass = 'rounded-[10px] border border-[var(--rule)] bg-[var(--card)]';

/** Eyebrow + content: one section of the phone page. */
export const MobileSection = ({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  /** Right-aligned control in the section header ("+ Add song"). */
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="mb-4">
    <div
      className={`${lessonMono} mb-1 flex min-h-11 items-center gap-2 px-0.5 text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]`}
    >
      <span>{title}</span>
      {count != null && <span className="text-[var(--ink-3)]">· {count}</span>}
      {action && <span className="ml-auto normal-case tracking-normal">{action}</span>}
    </div>
    {children}
  </section>
);

const personCardClass =
  'flex min-h-11 items-center gap-3 rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-3.5 py-3 text-inherit no-underline';

/** The counterpart card: a link to the student for staff, plain text for the student. */
export const CounterpartCard = ({
  lesson,
  canEdit,
  counterpartDisplay,
  levelLabel,
}: {
  lesson: LessonDetail;
  canEdit: boolean;
  counterpartDisplay: string;
  /** The student's level, already translated (staff view only). */
  levelLabel?: string | null;
}) => {
  const body = (
    <>
      <StudentInitials
        name={counterpartDisplay}
        email={canEdit ? lesson.studentEmail : null}
        color={canEdit ? lesson.studentColor : lesson.teacherColor}
        size={36}
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{counterpartDisplay}</div>
        {canEdit && levelLabel && <div className={`${mobileMono} text-xs`}>{levelLabel}</div>}
      </div>
      {canEdit && <ChevronRight size={16} className="text-[var(--ink-4)]" aria-hidden="true" />}
    </>
  );
  return canEdit ? (
    <Link href={`/dashboard/users/${lesson.studentId}`} className={personCardClass}>
      {body}
    </Link>
  ) : (
    <div className={personCardClass}>{body}</div>
  );
};
