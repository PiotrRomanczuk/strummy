'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { updateDeletionChecklist } from '@/app/actions/account-deletion-requests';
import type {
  ChecklistChange,
  ChecklistError,
  ChecklistKey,
  DeletionOutcome,
} from '@/lib/services/account-deletion.types';

import { withTick } from './deletion-requests.helpers';

/** The record shown; a newer one from the list (router refresh) replaces it. */
function useLatestRecord(initial: DeletionOutcome) {
  const [outcome, setOutcome] = useState(initial);
  const [shown, setShown] = useState(initial);
  if (initial !== shown) {
    setShown(initial);
    setOutcome(initial);
  }
  return [outcome, setOutcome] as const;
}

/**
 * The admin's ticks on a stored outcome. Each tick sends ONE change; the
 * server merges it into the stored row and answers with the row as stored,
 * which the screen then shows. A newer record from the list (after any save
 * the page is refreshed) replaces what is shown. A failed save puts the tick
 * back, says so and reloads the list, so the screen catches up with a change
 * another admin made.
 */
export function useDeletionChecklist(initial: DeletionOutcome) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [outcome, setOutcome] = useLatestRecord(initial);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<ChecklistError | 'lost' | null>(null);

  const save = async (change: ChecklistChange, optimistic: DeletionOutcome) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const before = outcome;
    setIsSaving(true);
    setError(null);
    setOutcome(optimistic);
    try {
      const response = await updateDeletionChecklist({ profileId: outcome.profileId, change });
      if ('error' in response) {
        setOutcome(before);
        setError(response.error);
        if (response.error === 'failed') router.refresh();
        return;
      }
      setOutcome(response.outcome);
      router.refresh();
    } catch {
      setOutcome(before);
      setError('lost');
      router.refresh();
    } finally {
      inFlight.current = false;
      setIsSaving(false);
    }
  };

  const toggle = (key: ChecklistKey, isChecked: boolean) =>
    save(
      { kind: 'tick', key, isChecked },
      { ...outcome, checkedItems: withTick(outcome.checkedItems, key, isChecked) }
    );

  return {
    outcome,
    isSaving,
    error,
    toggle,
    finish: () => save({ kind: 'finish' }, outcome),
  };
}
