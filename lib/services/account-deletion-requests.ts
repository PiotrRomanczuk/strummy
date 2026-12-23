import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { DELETION_GRACE_PERIOD_DAYS } from '@/lib/auth/account-deletion.constants';
import { authorizeAction } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database.types';

import { OUTCOME_COLUMNS, outcomeOf } from './account-deletion-outcome';
import type {
  DeletionOutcome,
  DeletionRequest,
  DeletionRequestList,
  ManualReason,
} from './account-deletion.types';

const log = createLogger('account-deletion-requests');

type Client = SupabaseClient<Database>;
type ProfileRow = Pick<
  Database['public']['Tables']['profiles']['Row'],
  | 'id'
  | 'full_name'
  | 'email'
  | 'deletion_requested_at'
  | 'is_admin'
  | 'is_teacher'
  | 'is_student'
  | 'is_parent'
>;

const DAY_MS = 86_400_000;
/** Open requests are never cut by done ones; past this many, the screen says so. */
export const OPEN_LIMIT = 200;
/** Only the newest done requests are listed. */
export const DONE_LIMIT = 50;
const COLUMNS =
  'id, full_name, email, deletion_requested_at, is_admin, is_teacher, is_student, is_parent';
const ANONYMIZED_EMAIL_LIKE = 'deleted-%@anonymized.invalid';

/** The address `anonymize_account` gives a profile (migration 20261223170000). */
export const anonymizedEmailFor = (profileId: string) => `deleted-${profileId}@anonymized.invalid`;

/**
 * Same order as the function's refusals. `user_roles` is not read: it is a
 * retired table nothing writes (lib/services/calcom-teacher.ts) and RLS hides
 * it from a session; should a stray row remain, the action reports
 * `teacher_or_admin` from the function itself.
 */
function manualReasonOf(row: ProfileRow, hasChildren: boolean): ManualReason | null {
  if (row.is_admin || row.is_teacher) return 'teacher_or_admin';
  if (!row.is_student) return 'not_a_student';
  if (row.is_parent || hasChildren) return 'is_parent';
  return null;
}

function toRequest(
  row: ProfileRow,
  hasChildren: boolean,
  outcome: DeletionOutcome | null,
  now: Date
) {
  const requestedAt = row.deletion_requested_at as string;
  const due = new Date(new Date(requestedAt).getTime() + DELETION_GRACE_PERIOD_DAYS * DAY_MS);
  const daysLeft = Math.ceil((due.getTime() - now.getTime()) / DAY_MS);
  const isDone = row.email === anonymizedEmailFor(row.id);
  const manualReason = isDone ? null : manualReasonOf(row, hasChildren);
  const state = isDone ? 'done' : manualReason ? 'manual' : daysLeft > 0 ? 'waiting' : 'due';
  return {
    profileId: row.id,
    name: row.full_name,
    email: isDone ? null : row.email,
    requestedAt,
    dueAt: due.toISOString(),
    daysLeft,
    state,
    manualReason,
    outcome: isDone ? outcome : null,
  } satisfies DeletionRequest;
}

const ORDER: Record<DeletionRequest['state'], number> = { due: 0, manual: 1, waiting: 2, done: 3 };

const requested = (db: Client) =>
  db.from('profiles').select(COLUMNS).not('deletion_requested_at', 'is', null);

/** Open requests (oldest first), done ones (newest first), each one more than shown. */
async function readRows(db: Client) {
  const [open, done] = await Promise.all([
    requested(db)
      .not('email', 'like', ANONYMIZED_EMAIL_LIKE)
      .order('deletion_requested_at', { ascending: true })
      .limit(OPEN_LIMIT + 1),
    requested(db)
      .like('email', ANONYMIZED_EMAIL_LIKE)
      .order('deletion_requested_at', { ascending: false })
      .limit(DONE_LIMIT + 1),
  ]);
  if (open.error || done.error) return null;
  return { open: (open.data ?? []) as ProfileRow[], done: (done.data ?? []) as ProfileRow[] };
}

/** Every open request past its term, not only the listed ones. */
async function countOverdue(db: Client, now: Date) {
  const cutoff = new Date(now.getTime() - DELETION_GRACE_PERIOD_DAYS * DAY_MS).toISOString();
  const { count, error } = await db
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .lte('deletion_requested_at', cutoff)
    .not('email', 'like', ANONYMIZED_EMAIL_LIKE);
  return error ? null : (count ?? 0);
}

/** Which open ones are parents, and the stored records of the done ones. */
async function readDetails(db: Client, openIds: string[], doneIds: string[]) {
  const [children, outcomes] = await Promise.all([
    openIds.length
      ? db.from('profiles').select('parent_id').in('parent_id', openIds)
      : { data: [], error: null },
    doneIds.length
      ? db.from('account_deletion_outcomes').select(OUTCOME_COLUMNS).in('profile_id', doneIds)
      : { data: [], error: null },
  ]);
  if (children.error || outcomes.error) return null;
  const parents = new Set((children.data ?? []).map((c) => c.parent_id));
  const byProfile = new Map<string, DeletionOutcome>();
  for (const raw of outcomes.data ?? []) {
    const outcome = outcomeOf(raw);
    if (outcome) byProfile.set(outcome.profileId, outcome);
  }
  return { parents, byProfile };
}

/**
 * Profiles with a deletion request: every open one (up to OPEN_LIMIT, never
 * pushed out by done ones), then the newest DONE_LIMIT done ones with their
 * stored record. Runs on the caller's own client: `profiles_select_staff`
 * and the outcomes policy let an admin read all of it, so a non-admin
 * session gets at most what it already sees. `null` when a read failed (the
 * screen says so rather than "no requests").
 */
export async function listDeletionRequests(
  db: Client,
  now: Date
): Promise<DeletionRequestList | null> {
  const [rows, overdueCount] = await Promise.all([readRows(db), countOverdue(db, now)]);
  if (!rows || overdueCount === null) {
    log.error('Could not read the deletion requests');
    return null;
  }
  const open = rows.open.slice(0, OPEN_LIMIT);
  const done = rows.done.slice(0, DONE_LIMIT);
  const details = await readDetails(
    db,
    open.map((r) => r.id),
    done.map((r) => r.id)
  );
  if (!details) {
    log.error('Could not read the parent links or the stored outcomes');
    return null;
  }
  const requests = [...open, ...done]
    .map((r) => toRequest(r, details.parents.has(r.id), details.byProfile.get(r.id) ?? null, now))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return {
    requests,
    overdueCount,
    openTruncated: rows.open.length > OPEN_LIMIT,
    doneTruncated: rows.done.length > DONE_LIMIT,
  };
}

/** Admin only: the list for the screen, or the refusal. */
export async function readDeletionRequests(
  makeClient: () => Promise<Client> = createClient
): Promise<{ list: DeletionRequestList | null } | { error: string }> {
  const auth = await authorizeAction({ roles: ['admin'] });
  if ('error' in auth) return { error: auth.error };
  return { list: await listDeletionRequests(await makeClient(), new Date()) };
}
