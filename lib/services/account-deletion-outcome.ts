import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

import { checklistKeysOf, knownChecklistKeys } from './account-deletion-checklist';
import type {
  ChecklistChange,
  ChecklistError,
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

type Db = SupabaseClient<Database>;

/** Reads the row with its version (updated_at), which the write below must still match. */
async function readForChange(db: Db, profileId: string) {
  const read = await db
    .from('account_deletion_outcomes')
    .select(`${OUTCOME_COLUMNS}, updated_at`)
    .eq('profile_id', profileId)
    .maybeSingle();
  if (read.error) {
    log.error('Could not read the deletion outcome', { profileId, code: read.error.code });
    return { error: 'failed' as const };
  }
  const outcome = outcomeOf(read.data);
  const version = asObject(read.data).updated_at;
  if (!outcome || outcome.finishedAt || typeof version !== 'string') {
    return { error: 'not_found' as const };
  }
  return { outcome, version };
}

/** The columns to write for one change, from the row just read; null = refused. */
function columnsFor(current: DeletionOutcome, change: ChecklistChange) {
  if (change.kind === 'finish') {
    const ticks = current.checkedItems;
    const isComplete = checklistKeysOf(current.externalCopies).every((k) => ticks.includes(k));
    if (!isComplete) return null;
    return { checked_items: ticks, finished_at: new Date().toISOString(), external_copies: {} };
  }
  const rest = current.checkedItems.filter((key) => key !== change.key);
  return { checked_items: knownChecklistKeys(change.isChecked ? [...rest, change.key] : rest) };
}

/**
 * Applies ONE change to the stored checklist: a tick (key, isChecked) merged
 * into the row as it is now, or `finish`, which closes it once every present
 * item is ticked in the stored row and empties the outside ids. The write is
 * conditional on the row's updated_at: if another admin changed it between
 * the read and the write, nothing is written and the answer is `failed`, so
 * no tick is ever lost. Runs on the admin's own client (`makeClient`): RLS
 * lets only an admin update, and only these columns are granted. Returns the
 * row as stored, so the screen shows the fresh state.
 */
export async function saveChecklist(
  makeClient: () => Promise<Db>,
  profileId: string,
  change: ChecklistChange
): Promise<{ outcome: DeletionOutcome } | { error: ChecklistError }> {
  const db = await makeClient();
  const read = await readForChange(db, profileId);
  if ('error' in read) return read;
  const columns = columnsFor(read.outcome, change);
  if (!columns) return { error: 'not_complete' };
  const { data, error } = await db
    .from('account_deletion_outcomes')
    .update(columns)
    .eq('profile_id', profileId)
    .eq('updated_at', read.version)
    .is('finished_at', null)
    .select(OUTCOME_COLUMNS)
    .maybeSingle();
  const outcome = outcomeOf(data);
  if (error || !outcome) {
    // No row: it changed (or was finished) since the read.
    log.error('Could not save the deletion checklist', { profileId, code: error?.code });
    return { error: 'failed' };
  }
  if (change.kind === 'finish') log.info('Deletion checklist finished', { profileId });
  return { outcome };
}
