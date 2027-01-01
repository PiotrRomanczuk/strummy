import type { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Upper bound on upcoming lessons read for one page of the list. Rows come
 * back earliest first, so every student whose next lesson falls inside the
 * first NEXT_LESSONS_CAP upcoming lessons of the page gets it; only a page
 * whose students have more than this many lessons booked ahead could leave a
 * far-off "next lesson" empty.
 */
export const NEXT_LESSONS_CAP = 1000;

/** Whose lessons count as "next lesson": the viewing teacher's own, or (admin) anyone's. */
export type NextLessonViewer = { profileId: string; isAdmin: boolean };

/**
 * auth.users is unreadable by the authenticated role, so sign-in state comes
 * from a SECURITY DEFINER helper (admin/teacher only). It returns only the ids
 * that HAVE signed in, so anything absent is treated as unclaimed. A failure
 * here degrades to "nobody has signed in", which at worst offers a redundant
 * resend button -- never hides a student.
 */
export async function loadSignedIn(supabase: Client, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase.rpc('profiles_signed_in', { p_profile_ids: ids });
  if (error) {
    logger.warn('[users-list-queries] signed-in lookup failed', { error: error.message });
    return new Set();
  }
  return new Set((data ?? []).map((r: { profile_id: string }) => r.profile_id));
}

/**
 * Earliest upcoming SCHEDULED lesson per student, for the whole page in ONE
 * query (no N+1). A non-admin teacher sees only lessons they teach: RLS alone
 * would also let through lessons where the viewer is the student or a parent,
 * and a student shared with another teacher must not reveal that teacher's
 * calendar. Admins get the nearest lesson with anyone. A failure degrades to
 * "no next lesson", never to an error page.
 */
export async function loadNextLessons(
  supabase: Client,
  studentIds: string[],
  viewer: NextLessonViewer,
  now: Date = new Date()
): Promise<Map<string, string>> {
  const next = new Map<string, string>();
  if (studentIds.length === 0) return next;

  let query = supabase
    .from('lessons')
    .select('student_id, scheduled_at')
    .in('student_id', studentIds)
    .eq('status', 'SCHEDULED')
    .is('deleted_at', null)
    .gte('scheduled_at', now.toISOString());
  if (!viewer.isAdmin) query = query.eq('teacher_id', viewer.profileId);

  const { data, error } = await query
    .order('scheduled_at', { ascending: true })
    .limit(NEXT_LESSONS_CAP);
  if (error) {
    logger.warn('[users-list-queries] next-lesson lookup failed', { error: error.message });
    return next;
  }
  for (const row of (data ?? []) as { student_id: string; scheduled_at: string }[]) {
    if (!next.has(row.student_id)) next.set(row.student_id, row.scheduled_at);
  }
  return next;
}
