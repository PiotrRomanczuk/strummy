/** What the lesson → Google Calendar sync has to read first. */

import type { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

export type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Check if a user has Google Calendar integration enabled
 */
export async function hasGoogleIntegration(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('user_integrations')
    .select('access_token')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .single();

  return !error && !!data?.access_token;
}

/**
 * The auth id whose Google account receives this teacher's lessons, or null
 * when the teacher has not connected one. `lessons.teacher_id` is a profile
 * id, while `user_integrations` and the Google client are keyed by the auth
 * id — the two differ for every account created since S2, so passing the
 * profile id found no integration and nothing ever reached the calendar.
 */
export async function connectedGoogleUser(
  supabase: SupabaseClient,
  teacherProfileId: string
): Promise<string | null> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('user_id')
    .eq('id', teacherProfileId)
    .single();
  if (!profile?.user_id) return null;
  return (await hasGoogleIntegration(supabase, profile.user_id)) ? profile.user_id : null;
}

/**
 * Get student email for Google Calendar attendee
 */
export async function getStudentEmail(
  supabase: SupabaseClient,
  studentId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', studentId)
    .single();

  if (error || !data) {
    logger.error('Failed to fetch student email:', error);
    return null;
  }

  return data.email;
}

/**
 * The lesson's status before an edit, so that restoring a cancelled lesson can
 * be told from saving a scheduled one. Undefined when it cannot be read.
 */
export async function lessonStatusBefore(
  supabase: SupabaseClient,
  lessonId: string
): Promise<string | undefined> {
  const { data, error } = await supabase
    .from('lessons')
    .select('status')
    .eq('id', lessonId)
    .single();
  if (error) logger.error('Failed to read the lesson status', { lessonId, code: error.code });
  return data?.status ?? undefined;
}
