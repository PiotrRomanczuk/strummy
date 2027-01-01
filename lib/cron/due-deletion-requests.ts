import 'server-only';

import {
  ANONYMIZED_EMAIL_LIKE,
  DELETION_GRACE_PERIOD_DAYS,
} from '@/lib/auth/account-deletion.constants';
import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

const log = createLogger('cron:due-deletion-requests');

const DAY_MS = 86_400_000;
/** The admins hear about a request this many days before its term. */
export const NOTICE_DAYS = 7;

export interface DueDeletionRequests {
  /** Past the 30 days. */
  overdue: number;
  /** Due within the next NOTICE_DAYS days. */
  dueSoon: number;
}

/** Open deletion requests near or past their term, counted by the age of the request. */
export async function countDueDeletionRequests(
  now: Date,
  admin = createAdminClient()
): Promise<DueDeletionRequests> {
  const requestedBefore = async (days: number) => {
    const { count, error } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .lte('deletion_requested_at', new Date(now.getTime() - days * DAY_MS).toISOString())
      .not('email', 'like', ANONYMIZED_EMAIL_LIKE);
    if (error || count === null) {
      log.error('Could not count the deletion requests', { code: error?.code });
      // A throw keeps the once-a-day window open: nobody was told.
      throw new Error('Could not count the deletion requests');
    }
    return count;
  };
  const [overdue, near] = await Promise.all([
    requestedBefore(DELETION_GRACE_PERIOD_DAYS),
    requestedBefore(DELETION_GRACE_PERIOD_DAYS - NOTICE_DAYS),
  ]);
  return { overdue, dueSoon: Math.max(0, near - overdue) };
}
