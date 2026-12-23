import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { DELETION_GRACE_PERIOD_DAYS } from '@/lib/auth/account-deletion.constants';
import { authorizeAction } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database.types';

import type { DeletionRequest, DeletionRequestList, ManualReason } from './account-deletion.types';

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
const LIST_LIMIT = 200;
const COLUMNS =
  'id, full_name, email, deletion_requested_at, is_admin, is_teacher, is_student, is_parent';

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

function toRequest(row: ProfileRow, requestedAt: string, hasChildren: boolean, now: Date) {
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
  } satisfies DeletionRequest;
}

const ORDER: Record<DeletionRequest['state'], number> = { due: 0, manual: 1, waiting: 2, done: 3 };

/**
 * Every profile with a deletion request, open ones first. Runs on the
 * caller's own client: `profiles_select_staff` lets an admin read every
 * profile, so a non-admin session gets at most what it already sees.
 * `null` when a read failed (the screen says so rather than "no requests").
 */
export async function listDeletionRequests(
  db: Client,
  now: Date
): Promise<DeletionRequestList | null> {
  const { data, error } = await db
    .from('profiles')
    .select(COLUMNS)
    .not('deletion_requested_at', 'is', null)
    .order('deletion_requested_at', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) {
    log.error('Could not read the deletion requests', { error: error.message });
    return null;
  }
  const rows = (data ?? []) as ProfileRow[];
  const ids = rows.map((r) => r.id);
  const children = ids.length
    ? await db.from('profiles').select('parent_id').in('parent_id', ids)
    : { data: [], error: null };
  if (children.error) {
    log.error('Could not read the parent links', { error: children.error.message });
    return null;
  }
  const parents = new Set((children.data ?? []).map((c) => c.parent_id));
  const requests = rows
    .map((r) => toRequest(r, r.deletion_requested_at as string, parents.has(r.id), now))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  const overdueCount = requests.filter((r) => r.state !== 'done' && r.daysLeft <= 0).length;
  return { requests, overdueCount };
}

/** Admin only: the list for the screen, or the refusal. */
export async function readDeletionRequests(
  makeClient: () => Promise<Client> = createClient
): Promise<{ list: DeletionRequestList | null } | { error: string }> {
  const auth = await authorizeAction({ roles: ['admin'] });
  if ('error' in auth) return { error: auth.error };
  return { list: await listDeletionRequests(await makeClient(), new Date()) };
}
