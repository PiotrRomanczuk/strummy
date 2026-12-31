'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { confirmLessonAttendance } from '@/app/actions/lesson-attendance';
import { showLessonSaveWarnings } from '@/components/lessons/form/lesson-form-errors.helpers';
import { Button } from '@/components/ui/button';
import type { AttendanceOutcome } from '@/schemas/LessonAttendanceSchema';

type Props = {
  lessonId: string;
  /** `notHeldBillable` is there only when lessons are paid for in Strummy. */
  labels: {
    held: string;
    notHeld: string;
    notHeldBillable?: string;
    failed: string;
    /** The pair no longer works together: trying again will not help. */
    ended: string;
    /** With `onKeep`: leaves the answer as it is. */
    keep?: string;
  };
  /** The answer being corrected; it is not offered again. */
  from?: AttendanceOutcome;
  onSaved?: () => void;
  onKeep?: () => void;
};

const ANSWERS = [
  { outcome: 'held', label: 'held', testId: 'attendance-held', className: 'flex-1' },
  { outcome: 'not_held', label: 'notHeld', testId: 'attendance-not-held', className: 'flex-1' },
  {
    outcome: 'not_held_billable',
    label: 'notHeldBillable',
    testId: 'attendance-not-held-billable',
    className: 'w-full',
  },
] as const;

/** The answers for one past lesson. Refreshes the page data on success. */
export const AttendanceReviewActions = ({ lessonId, labels, from, onSaved, onKeep }: Props) => {
  const router = useRouter();
  const t = useTranslations('Lessons');
  const [isPending, startTransition] = useTransition();
  const [failure, setFailure] = useState<'failed' | 'ended' | null>(null);

  const answer = (outcome: AttendanceOutcome) => {
    setFailure(null);
    startTransition(async () => {
      // Offline, the call itself throws; the lesson was not saved either way.
      const result = await confirmLessonAttendance(lessonId, outcome, from).catch(() => null);
      // After an await the rest needs its own transition, or the buttons would
      // come back to life before the refreshed page is on screen.
      startTransition(() => {
        if (!result || 'error' in result) {
          setFailure(result?.hasCollaborationEnded ? 'ended' : 'failed');
          return;
        }
        showLessonSaveWarnings(result.warnings, t);
        router.refresh();
        onSaved?.();
      });
    });
  };

  return (
    <div className="flex w-full flex-wrap gap-1.5">
      {ANSWERS.filter(({ outcome, label }) => outcome !== from && labels[label]).map((option) => (
        <Button
          key={option.outcome}
          size="sm"
          variant={option.outcome === 'held' ? 'default' : 'outline'}
          className={option.className}
          disabled={isPending}
          onClick={() => answer(option.outcome)}
          data-testid={option.testId}
        >
          {labels[option.label]}
        </Button>
      ))}
      {onKeep && (
        <Button
          size="sm"
          variant="ghost"
          className="w-full"
          disabled={isPending}
          onClick={onKeep}
          data-testid="attendance-keep"
        >
          {labels.keep}
        </Button>
      )}
      {failure && (
        <p role="alert" className="m-0 w-full text-[13px] text-[var(--danger)]">
          {labels[failure]}
        </p>
      )}
    </div>
  );
};
