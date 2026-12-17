import Link from 'next/link';
import { Check } from 'lucide-react';

import type { LessonAssignment } from '@/lib/services/lesson-detail-queries';
import { cn } from '@/lib/utils';

import { mobileMono } from './LessonDetail.MobileParts';

/** One assignment set at this lesson: tick box, title, due date. */
export const MobileAssignmentRow = ({
  a,
  isFirst,
  locale,
  dueLabel,
}: {
  a: LessonAssignment;
  isFirst: boolean;
  locale: string;
  dueLabel: (date: string) => string;
}) => {
  const isDone = a.status === 'completed';
  return (
    <Link
      href={`/dashboard/assignments/${a.id}`}
      className={cn(
        'ui-tap-row flex gap-2.5 border-b border-[var(--rule)] py-2.5 text-inherit no-underline',
        isFirst && 'border-t'
      )}
    >
      <span
        className={cn(
          'mt-0.5 grid size-4 shrink-0 place-items-center rounded border-[1.5px]',
          isDone
            ? 'border-[var(--success)] bg-[var(--success)] text-[var(--on-accent)]'
            : 'border-[var(--rule)] bg-[var(--card)]'
        )}
      >
        {isDone && <Check size={10} strokeWidth={2.6} aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] leading-snug">{a.title}</div>
        {a.dueDate && (
          <div className={cn(mobileMono, 'mt-0.5')}>
            {dueLabel(
              new Date(a.dueDate).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
            )}
          </div>
        )}
      </div>
    </Link>
  );
};
