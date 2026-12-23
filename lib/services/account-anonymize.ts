import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

import { outcomeOf } from './account-deletion-outcome';
import type { CarryOutError, CarryOutResult } from './account-deletion.types';

const log = createLogger('account-anonymize');

/**
 * The refusals `anonymize_account` raises as 'anonymize_account: <reason>'
 * (P0001). They are raised before anything changes, so the transaction rolls
 * back whole: the screen may say "nothing was changed" for these, and for the
 * two BUSY_CODES, but not for 'failed'.
 */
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

function refusalOf(error: { code?: string; message?: string }): CarryOutError {
  if (error.code && BUSY_CODES.has(error.code)) return 'busy';
  const reason = /(?:anonymize_account|carry_out_account_deletion): (\w+)/.exec(
    error.message ?? ''
  )?.[1];
  if (error.code === 'P0001' && reason === 'not_an_admin') return 'forbidden';
  const known = REFUSALS.find((r) => r === reason);
  if (error.code === 'P0001' && known) return known;
  log.error('anonymize_account failed', { code: error.code, error: error.message });
  return 'failed';
}

/**
 * Carries out one deletion request and records it: `carry_out_account_deletion`
 * runs `anonymize_account` (the term and the refusals included) and writes the
 * outcome row in the same transaction, so a lost response cannot lose the
 * checklist. `db` must be a service-role client (the function is granted to
 * service_role only); the caller checks that an admin is asking and passes
 * that admin's profile id, which the function checks again.
 */
export async function anonymizeProfile(
  db: SupabaseClient<Database>,
  profileId: string,
  adminProfileId: string
): Promise<{ result: CarryOutResult } | { error: CarryOutError }> {
  const { data, error } = await db.rpc('carry_out_account_deletion', {
    p_profile_id: profileId,
    p_admin_id: adminProfileId,
  });
  if (error) return { error: refusalOf(error) };
  const out = (data ?? {}) as Json;
  if (out.status !== 'anonymized' && out.status !== 'already_anonymized') {
    log.error('carry_out_account_deletion returned an unknown status', {
      status: String(out.status),
    });
    return { error: 'failed' };
  }
  const outcome = outcomeOf(out.outcome);
  if (out.status === 'anonymized') {
    log.info('Deletion request carried out', { profileId, adminProfileId });
  }
  return { result: { status: out.status, outcome } };
}
