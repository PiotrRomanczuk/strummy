'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { updateDeletionChecklist } from '@/app/actions/account-deletion-requests';
import type {
  ChecklistError,
  ChecklistKey,
  DeletionOutcome,
} from '@/lib/services/account-deletion.types';

/**
 * The admin's ticks on a stored outcome, saved as they change, and closing
 * the checklist. A failed save puts the ticks back and says so.
 */
export function useDeletionChecklist(initial: DeletionOutcome) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [outcome, setOutcome] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<ChecklistError | 'lost' | null>(null);

  const save = async (checked: ChecklistKey[], finish: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const before = outcome;
    setIsSaving(true);
    setError(null);
    if (!finish) setOutcome({ ...outcome, checkedItems: checked });
    try {
      const response = await updateDeletionChecklist({
        profileId: outcome.profileId,
        checked,
        finish,
      });
      if ('error' in response) {
        setOutcome(before);
        setError(response.error);
        return;
      }
      setOutcome(response.outcome);
      if (finish) router.refresh();
    } catch {
      setOutcome(before);
      setError('lost');
    } finally {
      inFlight.current = false;
      setIsSaving(false);
    }
  };

  const toggle = (key: ChecklistKey, isChecked: boolean) => {
    const rest = outcome.checkedItems.filter((k) => k !== key);
    return save(isChecked ? [...rest, key] : rest, false);
  };

  return {
    outcome,
    isSaving,
    error,
    toggle,
    finish: () => save(outcome.checkedItems, true),
  };
}
