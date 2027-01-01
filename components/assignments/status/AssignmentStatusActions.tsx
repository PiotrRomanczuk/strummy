'use client';

import { useRef, type ComponentProps } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/label';
import { VALID_STATUS_TRANSITIONS, type AssignmentStatus } from '@/schemas/AssignmentSchema';

import { AssignmentHandIn } from './AssignmentStatusActions.HandIn';
import { useStatusChange } from './useStatusChange';

// Translation-key lookup for the target-status action verb.
const LABEL_KEYS: Record<string, string> = {
  in_progress: 'statusActionsStartWorking',
  completed: 'statusActionsMarkComplete',
};

// Students may only advance to these states; teachers/admin get the full set.
const STUDENT_TARGETS: AssignmentStatus[] = ['in_progress', 'completed'];

const PRIMARY_CLASS =
  'w-full max-md:fixed max-md:inset-x-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:w-auto max-md:shadow-lg';

function statusTargets(current: AssignmentStatus, canManage: boolean): AssignmentStatus[] {
  // Taking a completion back is the teacher's (the action and the RPC refuse a student).
  if (current === 'completed' && !canManage) return [];
  const targets = (VALID_STATUS_TRANSITIONS[current] ?? []) as AssignmentStatus[];
  return targets.filter(
    (status) => status !== 'cancelled' && (canManage || STUDENT_TARGETS.includes(status))
  );
}

/** Exactly one primary action, the natural next step; a finished one has none. */
function primaryOf(current: AssignmentStatus, targets: AssignmentStatus[]) {
  if (current === 'completed') return undefined;
  return targets.find((s) => s === 'in_progress') ?? targets.find((s) => s === 'completed');
}

type StatusButtonProps = ComponentProps<typeof Button> & {
  target: AssignmentStatus;
  isPrimary: boolean;
  isReopen: boolean;
  busy: AssignmentStatus | null;
};

/** The rest of the props come from the dialog trigger around it. */
const StatusButton = ({ target, isPrimary, isReopen, busy, ...props }: StatusButtonProps) => {
  const t = useTranslations('Assignments');
  return (
    <Button
      type="button"
      data-testid={`assignment-status-${isReopen ? 'reopen' : target}`}
      variant={isPrimary ? 'default' : 'secondary'}
      disabled={busy !== null}
      loading={busy === target}
      className={isPrimary ? PRIMARY_CLASS : undefined}
      {...props}
    >
      {t(isReopen ? 'statusActionsReopen' : LABEL_KEYS[target])}
    </Button>
  );
};

const NoFurtherActions = () => {
  const t = useTranslations('Assignments');
  return (
    <p className="font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">
      {t('statusActionsNoFurtherActions')}
    </p>
  );
};

type Props = {
  assignmentId: string;
  currentStatus: AssignmentStatus;
  canManage: boolean; // teacher or admin
  /** See AssignmentHandIn. */
  pinHref?: string;
};

/**
 * Status buttons for the allowed transitions. Cancelling is not here: it lives
 * in the detail toolbar's "More" menu, behind a confirmation.
 */
export const AssignmentStatusActions = ({
  assignmentId,
  currentStatus,
  canManage,
  pinHref,
}: Props) => {
  const t = useTranslations('Assignments');
  const { busy, error, move } = useStatusChange(assignmentId, currentStatus);
  const areaRef = useRef<HTMLDivElement>(null);
  const targets = statusTargets(currentStatus, canManage);
  const primary = primaryOf(currentStatus, targets);
  const isReopen = currentStatus === 'completed';

  // The pressed button is busy, then replaced: the area keeps the keyboard's place.
  const holdFocus = () => areaRef.current?.focus({ preventScroll: true });
  const moveNow = async (next: AssignmentStatus) => {
    holdFocus();
    if ((await move(next)) && isReopen) toast.success(t('statusActionsReopened'));
  };

  return (
    <div ref={areaRef} tabIndex={-1} className="flex flex-col gap-2.5 outline-none">
      {targets.length === 0 && <NoFurtherActions />}
      <div className="flex flex-wrap gap-2.5 empty:hidden">
        {targets.map((next) => {
          const shared = { target: next, isPrimary: next === primary, isReopen, busy };
          return next === 'completed' && !canManage ? (
            <AssignmentHandIn
              key={next}
              trigger={<StatusButton {...shared} />}
              onHandIn={() => move(next)}
              onFocusAway={holdFocus}
              pinHref={pinHref}
            />
          ) : (
            <StatusButton key={next} {...shared} onClick={() => moveNow(next)} />
          );
        })}
      </div>
      {error && (
        <FieldMessage tone="error" role="alert">
          {error}
        </FieldMessage>
      )}
      {/* On phones the primary button floats above the bottom bar (4rem, like
          the teacher's "+"); this keeps the page's last lines out from under it. */}
      {primary && <div aria-hidden="true" className="h-14 md:hidden" />}
    </div>
  );
};
