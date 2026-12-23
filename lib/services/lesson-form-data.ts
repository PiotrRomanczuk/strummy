import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

export type StudentOption = {
  id: string;
  name: string | null;
  email: string | null;
  /** `profiles.avatar_color`, for the pill picker's avatar. */
  color?: string | null;
  /** `profiles.skill_level`; null when the student has none on record. */
  level?: string | null;
  /** Recurring slot from the student form (#3744): ISO weekday, "HH:MM", minutes. */
  slot?: { day: number | null; time: string | null; minutes: number | null };
};

export type SongOption = {
  id: string;
  title: string;
  author: string | null;
  /** Optional so existing callers/fixtures that only need id+title still typecheck. */
  level?: string | null;
  /** Musical key, shown as "Eagles · Bm" on the song cards. */
  musicalKey?: string | null;
  /** `songs.category`; tells the exercises apart from the songs. */
  category?: string | null;
};

export type LessonEditData = {
  id: string;
  studentId: string;
  teacherId: string;
  title: string | null;
  notes: string | null;
  scheduledAt: string;
  status: string;
  durationMinutes: number | null;
  format: string | null;
  songIds: string[];
};

const STUDENT_OPTION_COLUMNS =
  'id, full_name, email, avatar_color, skill_level, lesson_day_of_week, lesson_time_local, lesson_duration_minutes';

/**
 * Students this teacher may pick when creating a lesson. Admins see every
 * student; teachers see only those in the `teacher_students` view (RLS-scoped).
 * Teachers can read profiles via the "Teachers can read all profiles" policy.
 */
export async function getStudentOptions(
  userId: string,
  isAdmin: boolean
): Promise<StudentOption[]> {
  const supabase = await createClient();

  if (isAdmin) {
    const { data, error } = await supabase
      .from('profiles')
      .select(STUDENT_OPTION_COLUMNS)
      .eq('is_student', true)
      .order('full_name', { ascending: true });
    if (error) {
      logger.warn('[lesson-form-data] admin student options error', { error: error.message });
      return [];
    }
    return (data ?? []).map(toStudentOption);
  }

  const { data: pairs, error: pairsError } = await supabase
    .from('teacher_students')
    .select('student_id')
    .eq('teacher_id', userId);
  if (pairsError || !pairs || pairs.length === 0) return [];

  const ids = Array.from(new Set(pairs.map((p) => p.student_id))).filter(Boolean);
  const { data, error } = await supabase
    .from('profiles')
    .select(STUDENT_OPTION_COLUMNS)
    .in('id', ids)
    .order('full_name', { ascending: true });
  if (error) {
    logger.warn('[lesson-form-data] teacher student options error', { error: error.message });
    return [];
  }
  return (data ?? []).map(toStudentOption);
}

const toStudentOption = (row: {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_color?: string | null;
  skill_level?: string | null;
  lesson_day_of_week?: number | null;
  lesson_time_local?: string | null;
  lesson_duration_minutes?: number | null;
}): StudentOption => ({
  id: row.id,
  name: row.full_name ?? null,
  email: row.email ?? null,
  color: row.avatar_color ?? null,
  level: row.skill_level ?? null,
  slot: {
    day: row.lesson_day_of_week ?? null,
    time: row.lesson_time_local ?? null,
    minutes: row.lesson_duration_minutes ?? null,
  },
});

/** All active songs (teachers/admins may read the full library via RLS). */
export async function getSongOptions(): Promise<SongOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('songs')
    .select('id, title, author, level, key, category')
    .is('deleted_at', null)
    .order('title', { ascending: true });
  if (error) {
    logger.warn('[lesson-form-data] song options error', { error: error.message });
    return [];
  }
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    author: (row.author as string) ?? null,
    level: (row.level as string | null) ?? null,
    musicalKey: (row.key as string | null) ?? null,
    category: (row.category as string | null) ?? null,
  }));
}

/** Load a single lesson for the edit form (RLS-scoped). Returns null if hidden. */
export async function getLessonForEdit(lessonId: string): Promise<LessonEditData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select(
      'id, student_id, teacher_id, title, notes, scheduled_at, status, duration_minutes, format, lesson_songs(song_id)'
    )
    .eq('id', lessonId)
    .is('deleted_at', null)
    .single();

  if (error || !data) {
    if (error && error.code !== 'PGRST116') {
      logger.warn('[lesson-form-data] lesson-for-edit error', { error: error.message });
    }
    return null;
  }

  return {
    id: data.id as string,
    studentId: data.student_id as string,
    teacherId: data.teacher_id as string,
    title: (data.title as string) ?? null,
    notes: (data.notes as string) ?? null,
    scheduledAt: data.scheduled_at as string,
    status: data.status as string,
    durationMinutes: (data.duration_minutes as number | null) ?? null,
    format: (data.format as string | null) ?? null,
    songIds: (data.lesson_songs ?? []).map((ls: { song_id: string }) => ls.song_id),
  };
}
