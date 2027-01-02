import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { maskShadowEmail } from '@/lib/auth/shadow-email';

export type StudentProfile = {
  id: string;
  fullName: string | null;
  email: string | null;
  createdAt: string | null;
  isShadow: boolean;
  inviteEmail: string | null;
  /**
   * Whether this student has ever signed in — distinct from `!isShadow`, which
   * only says an auth account exists. Sending an invite creates that account, so
   * an invited-but-unclaimed student reads as non-shadow while still needing a
   * (re)invite.
   */
  hasSignedIn: boolean;
  phone: string | null;
  instrument: string | null;
  skillLevel: string | null;
  avatarColor: string | null;
  /** `profiles.start_date` — "Since …" in the header; falls back to createdAt. */
  startDate: string | null;
  /** `profiles.student_status` — drives the archive / restore action (#1178). */
  studentStatus?: 'active' | 'archived';
};

export type StudentRepertoireRow = {
  id: string;
  songId: string;
  songTitle: string;
  songAuthor: string | null;
  status: string;
  totalPracticeMinutes: number;
  lastPracticedAt: string | null;
  /** Student picked this themselves ("want to learn") rather than being assigned it. */
  addedByStudent: boolean;
};

export type StudentRecentLesson = {
  id: string;
  scheduledAt: string;
  status: string;
  title: string | null;
  /** Lesson notes — the teacher-notes card lists the latest few. */
  notes: string | null;
};

export async function getStudentProfile(studentId: string): Promise<StudentProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, full_name, email, created_at, is_shadow, invite_email, phone, instrument, skill_level, avatar_color, start_date, student_status'
    )
    .eq('id', studentId)
    .single();

  if (error) {
    // 22P02: the URL segment is not a UUID. A plain 404, not a database fault.
    if (error.code !== 'PGRST116' && error.code !== '22P02') {
      logger.warn('[student-detail-queries] profile error', {
        error: error.message,
        code: error.code,
      });
    }
    return null;
  }

  // auth.users is unreadable by the authenticated role; this helper is
  // SECURITY DEFINER and admin/teacher-gated. On failure we fall back to
  // "not signed in", which only ever offers a redundant resend.
  const { data: signedIn, error: signedInError } = await supabase.rpc('profiles_signed_in', {
    p_profile_ids: [studentId],
  });
  if (signedInError) {
    logger.warn('[student-detail-queries] signed-in lookup failed', {
      error: signedInError.message,
    });
  }

  return {
    id: data.id as string,
    fullName: (data.full_name as string) ?? null,
    // An internal shadow_…@placeholder.com address is not the student's (#3754).
    email: maskShadowEmail(data.email as string | null),
    createdAt: (data.created_at as string) ?? null,
    isShadow: (data.is_shadow as boolean) ?? false,
    inviteEmail: (data.invite_email as string) ?? null,
    hasSignedIn: (signedIn ?? []).length > 0,
    phone: (data.phone as string | null) ?? null,
    instrument: (data.instrument as string | null) ?? null,
    skillLevel: (data.skill_level as string | null) ?? null,
    avatarColor: (data.avatar_color as string | null) ?? null,
    startDate: (data.start_date as string | null) ?? null,
    studentStatus: data.student_status === 'archived' ? 'archived' : 'active',
  };
}

export async function getStudentRepertoire(
  studentId: string,
  limit?: number
): Promise<StudentRepertoireRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from('student_repertoire')
    .select(
      'id, song_id, current_status, total_practice_minutes, last_practiced_at, added_by_student, songs:song_id!inner(title, author)'
    )
    .eq('student_id', studentId)
    // Deleting a song keeps the student's row (its history) but switches it off.
    .eq('is_active', true)
    // A deleted song keeps its row here (the progress is kept), but it is not in the repertoire any more.
    .is('songs.deleted_at', null)
    .order('last_practiced_at', { ascending: false, nullsFirst: false })
    // Tiebreaker: rows with no practice yet would otherwise come back in
    // arbitrary order, making the collapsed repertoire view non-deterministic.
    .order('created_at', { ascending: false });
  if (limit !== undefined) {
    query = query.limit(limit);
  }
  const { data, error } = await query;

  if (error) {
    logger.warn('[student-detail-queries] repertoire error', {
      error: error.message,
      code: error.code,
    });
    // Thrown, not []: the route's error state offers a retry; [] reads as "nothing yet".
    throw new Error('Failed to load the repertoire');
  }

  return (data ?? []).map((row) => {
    const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
    return {
      id: row.id as string,
      songId: row.song_id as string,
      songTitle: (song?.title as string) ?? 'Untitled',
      songAuthor: (song?.author as string) ?? null,
      status: row.current_status as string,
      totalPracticeMinutes: (row.total_practice_minutes as number) ?? 0,
      lastPracticedAt: (row.last_practiced_at as string) ?? null,
      addedByStudent: row.added_by_student === true,
    };
  });
}

export async function getStudentRecentLessons(
  studentId: string,
  limit = 12
): Promise<StudentRecentLesson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select('id, scheduled_at, status, title, notes')
    .eq('student_id', studentId)
    .is('deleted_at', null)
    .order('scheduled_at', { ascending: false })
    .limit(limit);

  if (error) {
    logger.warn('[student-detail-queries] lessons error', {
      error: error.message,
      code: error.code,
    });
    throw new Error('Failed to load recent lessons');
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    scheduledAt: row.scheduled_at as string,
    status: row.status as string,
    title: (row.title as string) ?? null,
    notes: (row.notes as string | null) ?? null,
  }));
}

/** All-time completed lessons for the student — the header's "Lessons" tile. */
export async function getStudentCompletedLessonCount(studentId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from('lessons')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .eq('status', 'COMPLETED')
    .is('deleted_at', null);
  if (error) {
    logger.warn('[student-detail-queries] completed count error', { error: error.message });
    return 0;
  }
  return count ?? 0;
}

export const totalPracticeMinutes = (rows: StudentRepertoireRow[]): number =>
  rows.reduce((sum, r) => sum + r.totalPracticeMinutes, 0);

export type StudentPreferences = {
  skillLevel: string;
  goals: string[];
  learningStyle: string[];
  /** Instruments the student has, from onboarding. Empty when never asked. */
  guitars: string[];
};

/**
 * Preferences (ASG-4/IDA-4) for the "About this student" line on the
 * teacher's detail view. skill_level is single-sourced on profiles
 * (20260727120000); goals and learning style remain onboarding-owned in
 * user_preferences. Null when neither source has anything to show.
 */
export async function getStudentPreferences(studentId: string): Promise<StudentPreferences | null> {
  const supabase = await createClient();

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('skill_level')
    .eq('id', studentId)
    .maybeSingle();

  if (profileError) {
    logger.warn('[student-detail-queries] preferences error', {
      error: profileError.message,
      code: profileError.code,
    });
    return null;
  }

  const { data: prefs, error: prefsError } = await supabase
    .from('user_preferences')
    .select('goals, learning_style, instrument_preference')
    .eq('profile_id', studentId)
    .maybeSingle();

  if (prefsError) {
    logger.warn('[student-detail-queries] preferences error', {
      error: prefsError.message,
      code: prefsError.code,
    });
    return null;
  }

  const skillLevel = (profile?.skill_level as string | null) ?? null;
  if (!prefs && !skillLevel) return null;

  return {
    skillLevel: skillLevel ?? '',
    goals: (prefs?.goals as string[]) ?? [],
    learningStyle: (prefs?.learning_style as string[]) ?? [],
    guitars: (prefs?.instrument_preference as string[]) ?? [],
  };
}
