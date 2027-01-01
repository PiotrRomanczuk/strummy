import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';

/** Sends one status change at a time; `move` tells whether it was saved. */
export function useStatusChange(assignmentId: string, currentStatus: AssignmentStatus) {
  const router = useRouter();
  const t = useTranslations('Assignments');
  const [busy, setBusy] = useState<AssignmentStatus | null>(null);
  const [error, setError] = useState('');
  /** A ref, not `busy`: two quick clicks come before the next render. */
  const isRunning = useRef(false);

  const move = async (next: AssignmentStatus): Promise<boolean> => {
    if (isRunning.current) return false;
    isRunning.current = true;
    setBusy(next);
    setError('');
    // A rejected call (offline, 500) resolves to null instead of leaving the button spinning.
    const result = await updateAssignmentStatusAction(assignmentId, next, currentStatus).catch(
      () => null
    );
    isRunning.current = false;
    setBusy(null);
    if (!result || 'error' in result) {
      setError(t(`actionErrors.${result?.error ?? 'failed'}`));
      return false;
    }
    router.refresh();
    return true;
  };

  return { busy, error, move };
}
