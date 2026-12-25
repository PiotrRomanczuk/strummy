import 'server-only';

import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

import { warsawToday } from './billing-dates';

const log = createLogger('package-expiry');

export type ExpiryReport = { success: boolean; error?: string; accounts: number };

/**
 * The dispatcher's daily job: what is left of a package after its last day
 * leaves the balance. The database recounts every account with a package that
 * expired in the last 60 days, so a lesson confirmed late corrects itself.
 */
export async function runPackageExpiryJob(): Promise<ExpiryReport> {
  // Service role: the job runs for every teacher and has no signed-in caller.
  const { data, error } = await createAdminClient().rpc('apply_due_package_expiries', {
    p_today: warsawToday(new Date()),
  });
  if (error) {
    log.error('Failed to expire packages', { error });
    return { success: false, error: 'Could not expire packages', accounts: 0 };
  }
  return { success: true, accounts: data ?? 0 };
}
