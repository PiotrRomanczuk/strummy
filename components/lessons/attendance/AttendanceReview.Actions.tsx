'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { confirmLessonAttendance } from '@/app/actions/lesson-attendance';
import { Button } from '@/components/ui/button';
import type { AttendanceOutcome } from '@/schemas/LessonAttendanceSchema';

type Props = {
  lessonId: string;
  /** `notHeldBillable` is there only when lessons are paid for in Strummy. */
  labels: { held: string; notHeld: string; notHeldBillable?: string; failed: string };
};

/** The answers for one past lesson. Refreshes the page data on success. */
export const AttendanceReviewActions = ({ lessonId, labels }: Props) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);

  const answer = (outcome: AttendanceOutcome) => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await confirmLessonAttendance(lessonId, outcome);
      if ('error' in result) {
        setHasFailed(true);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="flex w-full flex-wrap gap-1.5">
      <Button
        size="sm"
        className="flex-1"
        disabled={isPending}
        onClick={() => answer('held')}
        data-testid="attendance-held"
      >
        {labels.held}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="flex-1"
        disabled={isPending}
        onClick={() => answer('not_held')}
        data-testid="attendance-not-held"
      >
        {labels.notHeld}
      </Button>
      {labels.notHeldBillable && (
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          disabled={isPending}
          onClick={() => answer('not_held_billable')}
          data-testid="attendance-not-held-billable"
        >
          {labels.notHeldBillable}
        </Button>
      )}
      {hasFailed && (
        <p role="alert" className="m-0 w-full text-[13px] text-[var(--danger)]">
          {labels.failed}
        </p>
      )}
    </div>
  );
};
