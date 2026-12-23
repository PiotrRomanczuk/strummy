import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

import { checklistKeysOf, knownChecklistKeys } from './account-deletion-checklist';
import type {
  ChecklistError,
  ChecklistKey,
  DeletionOutcome,
  ExternalCopies,
} from './account-deletion.types';

const log = createLogger('account-deletion-outcome');

type Json = Record<string, unknown>;

/** The columns of account_deletion_outcomes the screen needs, with the admin's name. */
export const OUTCOME_COLUMNS =
  'profile_id, carried_out_at, lessons_cancelled, external_copies, checked_items, finished_at, admin:profiles!account_deletion_outcomes_carried_out_by_fkey(full_name)';

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;
const asObject = (raw: unknown): Json => (raw && typeof raw === 'object' ? (raw as Json) : {});

/** The outside copies as anonymize_account reports them (snake_case jsonb). */
export function externalCopiesOf(raw: unknown): ExternalCopies {
  const e = asObject(raw);
  return {
    avatarUrl: text(e.avatar_url),
    calendarEventIds: strings(e.calendar_event_ids),
    calcomBookingIds: strings(e.calcom_booking_ids),
    infaktClientId: text(e.infakt_client_id),
    transcriptExternalIds: strings(e.transcript_external_ids),
    driveFileIds: strings(e.drive_file_ids),
  };
}

/** One stored row (from the table or the function's to_jsonb) as the screen's shape. */
export function outcomeOf(raw: unknown): DeletionOutcome | null {
  const row = asObject(raw);
  if (typeof row.profile_id !== 'string' || typeof row.carried_out_at !== 'string') return null;
  const admin = asObject(Array.isArray(row.admin) ? row.admin[0] : row.admin);
  return {
    profileId: row.profile_id,
    carriedOutByName: text(admin.full_name),
    carriedOutAt: row.carried_out_at,
    lessonsCancelled: typeof row.lessons_cancelled === 'number' ? row.lessons_cancelled : 0,
    externalCopies: externalCopiesOf(row.external_copies),
    checkedItems: knownChecklistKeys(strings(row.checked_items)),
    finishedAt: text(row.finished_at),
  };
}

/**
 * Saves the admin's ticks; with `finish`, also closes the checklist, which
 * empties the outside ids (they are no longer needed). Runs on the admin's
 * own client (`makeClient`): RLS lets only an admin update, and only these
 * columns are granted. Finishing needs every present item ticked; a
 * finished checklist is not changed again.
 */
export async function saveChecklist(
  makeClient: () => Promise<SupabaseClient<Database>>,
  profileId: string,
  checked: ChecklistKey[],
  finish: boolean
): Promise<{ outcome: DeletionOutcome } | { error: ChecklistError }> {
  const db = await makeClient();
  const read = await db
    .from('account_deletion_outcomes')
    .select(OUTCOME_COLUMNS)
    .eq('profile_id', profileId)
    .maybeSingle();
  if (read.error) {
    log.error('Could not read the deletion outcome', { profileId, code: read.error.code });
    return { error: 'failed' };
  }
  const current = outcomeOf(read.data);
  if (!current || current.finishedAt) return { error: 'not_found' };
  const ticks = knownChecklistKeys(checked);
  if (finish && !checklistKeysOf(current.externalCopies).every((key) => ticks.includes(key))) {
    return { error: 'not_complete' };
  }
  const change = finish
    ? { checked_items: ticks, finished_at: new Date().toISOString(), external_copies: {} }
    : { checked_items: ticks };
  const { data, error } = await db
    .from('account_deletion_outcomes')
    .update(change)
    .eq('profile_id', profileId)
    .is('finished_at', null)
    .select(OUTCOME_COLUMNS)
    .maybeSingle();
  const outcome = outcomeOf(data);
  if (error || !outcome) {
    log.error('Could not save the deletion checklist', { profileId, code: error?.code });
    return { error: error ? 'failed' : 'not_found' };
  }
  if (finish) log.info('Deletion checklist finished', { profileId });
  return { outcome };
}
