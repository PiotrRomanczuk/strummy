'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import {
  SongRequestFormSchema,
  SongRequestReviewSchema,
  type SongRequestFormData,
  type SongRequestReviewData,
  type SongRequestRow,
  type SongRequestWithStudent,
} from '@/schemas/SongRequestSchema';
import { logger } from '@/lib/logger';
import * as z from 'zod';
import { runAction } from '@/lib/auth/action-auth';
import { notifySongRequested } from '@/lib/services/song-request-notify';
import {
  approveSongRequest,
  countPendingSongRequests,
  deny,
  moveSongRequest,
  refusalCode,
  type SongRequestDenied,
  type SongRequestMoved,
} from '@/lib/services/song-request-review';

export interface SubmitSongRequestResult {
  success: boolean;
  error?: string;
  request?: SongRequestRow;
}

/**
 * Student submits a song request
 */
export async function submitSongRequest(
  formData: SongRequestFormData
): Promise<SubmitSongRequestResult> {
  const { user, profileId, isStudent, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return guard;

  if (!user || !profileId) {
    return { success: false, error: 'Not authenticated' };
  }

  if (!isStudent) {
    return { success: false, error: 'Only students can submit song requests' };
  }

  const parsed = SongRequestFormSchema.safeParse(formData);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? 'Invalid form data';
    return { success: false, error: firstError };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('song_requests')
    .insert({
      student_id: profileId,
      title: parsed.data.title,
      artist: parsed.data.artist || null,
      notes: parsed.data.notes || null,
      url: parsed.data.url || null,
    })
    .select()
    .single();

  if (error) {
    logger.error('[submitSongRequest] Error:', error);
    return { success: false, error: 'Failed to submit request' };
  }

  await notifySongRequested(data);
  revalidatePath('/dashboard/songs');
  return { success: true, request: data as SongRequestRow };
}

export interface GetSongRequestsResult {
  requests: SongRequestWithStudent[];
  error?: string;
}

/**
 * A request whose student profile the viewer cannot read belongs to the demo
 * cohort (`profiles.hide_demo_profiles` hides it from real accounts). Showing
 * it as "Unknown student" would be a request nobody can identify, so it is left
 * out, like the demo student themselves.
 */
const hideUnreadableStudents = (requests: SongRequestWithStudent[]): SongRequestWithStudent[] =>
  requests.filter((request) => request.student !== null);

/**
 * Get song requests. Students see their own, teachers those of their students, admins all.
 */
export async function getSongRequests(statusFilter?: string): Promise<GetSongRequestsResult> {
  const { user, profileId, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();

  if (!user || !profileId) {
    return { requests: [], error: 'Not authenticated' };
  }

  const supabase = await createClient();

  let query = supabase
    .from('song_requests')
    .select('*, student:profiles!song_requests_student_id_fkey(id, full_name)')
    .order('created_at', { ascending: false });

  // Students only see their own (RLS handles this, but be explicit)
  if (isStudent && !isAdmin && !isTeacher) {
    query = query.eq('student_id', profileId);
  }

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;

  if (error) {
    logger.error('[getSongRequests] Error:', error);
    return { requests: [], error: 'Failed to load requests' };
  }

  return { requests: hideUnreadableStudents((data ?? []) as SongRequestWithStudent[]) };
}

export type ReviewSongRequestResult = SongRequestMoved | SongRequestDenied;

const STAFF_WRITE = { roles: ['admin', 'teacher'], write: true } as const;
const RequestIdSchema = z.string().uuid();

/**
 * Teacher approves or rejects a pending request of a student they teach. An
 * approval puts the song in the student's repertoire (`request.songId`).
 * Result: `{ ok: true, code: 'approved' | 'rejected', request }` or
 * `{ ok: false, code }` (lib/services/song-request-review.ts lists the codes).
 */
export async function reviewSongRequest(
  requestId: string,
  reviewData: SongRequestReviewData
): Promise<ReviewSongRequestResult> {
  return runAction(
    { ...STAFF_WRITE, name: 'reviewSongRequest' },
    async (caller) => {
      const id = RequestIdSchema.safeParse(requestId);
      const parsed = SongRequestReviewSchema.safeParse(reviewData);
      if (!id.success || !parsed.success) return deny('invalidInput');
      const { status, reviewNotes } = parsed.data;
      if (status === 'approved') return approveSongRequest(id.data, reviewNotes || null);
      return moveSongRequest({
        requestId: id.data,
        from: ['pending'],
        values: { status, review_notes: reviewNotes || null, reviewed_by: caller.profileId },
        code: status,
      });
    },
    refusalCode
  );
}

/** Takes a decision back: an approved or rejected request is pending again (`code: 'undone'`). */
export async function undoSongRequestReview(requestId: string): Promise<ReviewSongRequestResult> {
  return runAction(
    { ...STAFF_WRITE, name: 'undoSongRequestReview' },
    async () => {
      const id = RequestIdSchema.safeParse(requestId);
      if (!id.success) return deny('invalidInput');
      return moveSongRequest({
        requestId: id.data,
        from: ['approved', 'rejected'],
        values: { status: 'pending', review_notes: null, reviewed_by: null },
        code: 'undone',
      });
    },
    refusalCode
  );
}

/** Pending requests the caller may review, for the badge on the songs list: `{ ok: true, count }`. */
export async function getPendingSongRequestCount(): Promise<
  { ok: true; count: number } | SongRequestDenied
> {
  return runAction(
    { name: 'getPendingSongRequestCount', roles: ['admin', 'teacher'] },
    countPendingSongRequests,
    refusalCode
  );
}
