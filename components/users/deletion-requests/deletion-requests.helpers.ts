import { checklistKeysOf, checklistValuesOf } from '@/lib/services/account-deletion-checklist';
import type {
  ChecklistKey,
  DeletionOutcome,
  DeletionRequest,
  ExternalCopies,
} from '@/lib/services/account-deletion.types';

export const DELETION_REQUESTS_TEMPLATE =
  'minmax(0,1.6fr) 120px minmax(0,1fr) minmax(0,1.3fr) 130px';

/** Only a due student request gets the button (D1, D4); the function decides again anyway. */
export const canCarryOut = (request: DeletionRequest): boolean => request.state === 'due';

/** The typed word matches, ignoring case and surrounding spaces. */
export const isConfirmWord = (typed: string, word: string): boolean =>
  typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase();

export type ChecklistItem = {
  key: ChecklistKey;
  /** The ids or address to look for; empty for the e-mail item. */
  values: string[];
};

/** The copies outside the database to remove by hand, with what to look for. */
export function checklistItems(copies: ExternalCopies): ChecklistItem[] {
  const values = checklistValuesOf(copies);
  return checklistKeysOf(copies).map((key) => ({ key, values: values[key] }));
}

/**
 * The panel to show: with the list's copy of its record once the list has
 * one (the list is re-read after every save), else as it opened.
 */
export function freshPanel<P extends { outcome: DeletionOutcome | null }>(
  panel: P | null,
  requests: readonly DeletionRequest[]
): P | null {
  const shown = panel?.outcome;
  if (!panel || !shown) return panel;
  const fresh = requests.find((r) => r.profileId === shown.profileId)?.outcome;
  return fresh ? { ...panel, outcome: fresh } : panel;
}

/** The ticks after one change, in the list's order. */
export const withTick = (
  checked: readonly ChecklistKey[],
  key: ChecklistKey,
  isChecked: boolean
): ChecklistKey[] => [...checked.filter((k) => k !== key), ...(isChecked ? [key] : [])];
