import { revalidatePath } from 'next/cache';

import { ACTION_FORBIDDEN, ACTION_UNAUTHORIZED } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import type { SongRequestStatus } from '@/schemas/SongRequestSchema';

/** Why a request action did nothing. The view maps each code to a translated text. */
export type SongRequestErrorCode =
  | 'notAuthenticated'
  | 'notAllowed'
  | 'demoAccount'
  | 'invalidInput'
  | 'notFound'
  | 'alreadyReviewed'
  | 'notReviewed'
  | 'saveFailed'
  | 'loadFailed';

export type SongRequestDenied = { ok: false; code: SongRequestErrorCode };

/** A decision that went through: the request's new status, and what happened. */
export type SongRequestMoved = {
  ok: true;
  code: 'approved' | 'rejected' | 'undone';
  request: { id: string; status: SongRequestStatus };
};

const logger = createLogger('song-requests');

export const REQUESTS_PATH = '/dashboard/songs/requests';

export const deny = (code: SongRequestErrorCode): SongRequestDenied => ({ ok: false, code });

/** `runAction`'s refusal texts as codes. Anything else it refuses with is the demo-account block. */
export function refusalCode(error: string): SongRequestDenied {
  if (error === ACTION_UNAUTHORIZED) return deny('notAuthenticated');
  if (error === ACTION_FORBIDDEN) return deny('notAllowed');
  return deny('demoAccount');
}

/** Log the database error (its code only, never its text in a response) and refuse. */
function failed(step: string, code: SongRequestErrorCode, error: { code?: string }) {
  logger.error('[song-requests] Database error', { step, code: error.code });
  return deny(code);
}

type Move = {
  requestId: string;
  /** Statuses the request may be in now; anything else is refused. */
  from: readonly SongRequestStatus[];
  values: { status: SongRequestStatus; review_notes: string | null; reviewed_by: string | null };
  code: SongRequestMoved['code'];
};

/**
 * Move one request between statuses with the caller's session client. RLS lets
 * a teacher read and update only the requests of students they teach, so a
 * request of someone else's student is `notFound`, the same as a missing id.
 */
export async function moveSongRequest(move: Move): Promise<SongRequestMoved | SongRequestDenied> {
  const wrongStatus = deny(move.from.includes('pending') ? 'alreadyReviewed' : 'notReviewed');
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from('song_requests')
    .select('id, status')
    .eq('id', move.requestId)
    .maybeSingle();
  if (error) return failed('read', 'saveFailed', error);
  if (!row) return deny('notFound');
  if (!move.from.includes(row.status as SongRequestStatus)) return wrongStatus;

  const { data: updated, error: updateError } = await supabase
    .from('song_requests')
    .update(move.values)
    .eq('id', move.requestId)
    .in('status', [...move.from])
    .select('id');
  if (updateError) return failed('update', 'saveFailed', updateError);
  // Someone else decided between the read and the write.
  if (updated.length === 0) return wrongStatus;

  revalidatePath(REQUESTS_PATH);
  revalidatePath('/dashboard/songs');
  return { ok: true, code: move.code, request: { id: move.requestId, status: move.values.status } };
}

/**
 * Pending requests the caller may review. The inner join leaves out requests
 * whose student the caller cannot read, as the list on the requests page does.
 */
export async function countPendingSongRequests(): Promise<
  { ok: true; count: number } | SongRequestDenied
> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from('song_requests')
    .select('id, student:profiles!song_requests_student_id_fkey!inner(id)', {
      count: 'exact',
      head: true,
    })
    .eq('status', 'pending');
  if (error) return failed('count', 'loadFailed', error);
  return { ok: true, count: count ?? 0 };
}
