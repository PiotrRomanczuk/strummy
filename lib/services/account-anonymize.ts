import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

import type { CarryOutError, CarryOutResult, ExternalCopies } from './account-deletion.types';

const log = createLogger('account-anonymize');

/** The refusals `anonymize_account` raises as 'anonymize_account: <reason>' (P0001). */
const REFUSALS = [
  'profile_not_found',
  'teacher_or_admin',
  'not_a_student',
  'no_deletion_request',
  'grace_period_not_over',
  'is_parent',
] as const satisfies readonly CarryOutError[];

/** lock_not_available and query_canceled (lock_timeout / statement_timeout): try again. */
const BUSY_CODES = new Set(['55P03', '57014']);

type Json = Record<string, unknown>;

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;

function externalCopiesOf(raw: unknown): ExternalCopies {
  const e = (raw && typeof raw === 'object' ? raw : {}) as Json;
  return {
    avatarUrl: text(e.avatar_url),
    calendarEventIds: strings(e.calendar_event_ids),
    calcomBookingIds: strings(e.calcom_booking_ids),
    infaktClientId: text(e.infakt_client_id),
    transcriptExternalIds: strings(e.transcript_external_ids),
    driveFileIds: strings(e.drive_file_ids),
  };
}

function refusalOf(error: { code?: string; message?: string }): CarryOutError {
  if (error.code && BUSY_CODES.has(error.code)) return 'busy';
  const reason = /anonymize_account: (\w+)/.exec(error.message ?? '')?.[1];
  const known = REFUSALS.find((r) => r === reason);
  if (error.code === 'P0001' && known) return known;
  log.error('anonymize_account failed', { code: error.code, error: error.message });
  return 'failed';
}

/**
 * Carries out one deletion request: `anonymize_account` does all of it in one
 * transaction, the term and the refusals included. `db` must be a
 * service-role client (the function is granted to service_role only); the
 * caller checks that an admin is asking.
 */
export async function anonymizeProfile(
  db: SupabaseClient<Database>,
  profileId: string
): Promise<{ result: CarryOutResult } | { error: CarryOutError }> {
  const { data, error } = await db.rpc('anonymize_account', { p_profile_id: profileId });
  if (error) return { error: refusalOf(error) };
  const out = (data ?? {}) as Json;
  if (out.status === 'already_anonymized') return { result: { status: 'already_anonymized' } };
  if (out.status !== 'anonymized') {
    log.error('anonymize_account returned an unknown status', { status: String(out.status) });
    return { error: 'failed' };
  }
  return {
    result: {
      status: 'anonymized',
      lessonsCancelled: typeof out.lessons_cancelled === 'number' ? out.lessons_cancelled : 0,
      externalCopies: externalCopiesOf(out.external_copies),
    },
  };
}
