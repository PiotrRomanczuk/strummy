'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { VALID_STATUS_TRANSITIONS, type AssignmentStatus } from '@/schemas/AssignmentSchema';
import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';
import { Button } from '@/components/ui/button';

// Translation-key lookup for the target-status action verb.
const LABEL_KEYS: Record<string, string> = {
  in_progress: 'statusActionsStartWorking',
  completed: 'statusActionsMarkComplete',
};

// Students may only advance to these states; teachers/admin get the full set.
const STUDENT_TARGETS: AssignmentStatus[] = ['in_progress', 'completed'];

type Props = {
  assignmentId: string;
  currentStatus: AssignmentStatus;
  canManage: boolean; // teacher or admin
};

/**
 * Status buttons for the allowed transitions. Cancelling is not here: it lives
 * in the detail toolbar's "More" menu, behind a confirmation.
 */
export const AssignmentStatusActions = ({ assignmentId, currentStatus, canManage }: Props) => {
  const router = useRouter();
  const t = useTranslations('Assignments');
  const [busy, setBusy] = useState<AssignmentStatus | null>(null);
  const [error, setError] = useState('');

  const transitions = (VALID_STATUS_TRANSITIONS[currentStatus] ?? []) as AssignmentStatus[];
  const targets = (
    canManage ? transitions : transitions.filter((status) => STUDENT_TARGETS.includes(status))
  ).filter((status) => status !== 'cancelled');

  const onClick = useCallback(
    async (next: AssignmentStatus) => {
      if (busy) return;
      setBusy(next);
      setError('');
      // A rejected call (offline, 500) resolves to null instead of leaving the button spinning.
      const result = await updateAssignmentStatusAction(assignmentId, next).catch(() => null);
      setBusy(null);
      if (!result || 'error' in result) {
        setError(t(`actionErrors.${result?.error ?? 'failed'}`));
        return;
      }
      router.refresh();
    },
    [assignmentId, busy, router, t]
  );

  if (targets.length === 0) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">
        {t('statusActionsNoFurtherActions')}
      </p>
    );
  }

  // Exactly one primary action: the natural next step. Everything else is
  // secondary so the choice reads at a glance.
  const primaryTarget: AssignmentStatus | null = targets.includes('in_progress')
    ? 'in_progress'
    : targets.includes('completed')
      ? 'completed'
      : null;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-2.5">
        {targets.map((next) => {
          const isPrimary = next === primaryTarget;
          return (
            <Button
              key={next}
              type="button"
              data-testid={`assignment-status-${next}`}
              variant={isPrimary ? 'default' : 'secondary'}
              disabled={busy !== null}
              loading={busy === next}
              onClick={() => onClick(next)}
              className={
                isPrimary
                  ? 'w-full max-md:fixed max-md:inset-x-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:w-auto max-md:shadow-lg'
                  : undefined
              }
            >
              {LABEL_KEYS[next] ? t(LABEL_KEYS[next]) : next}
            </Button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {/* On phones the primary button floats above the bottom bar (4rem, like
          the teacher's "+"); this keeps the page's last lines out from under it. */}
      {primaryTarget && <div aria-hidden="true" className="h-14 md:hidden" />}
    </div>
  );
};
