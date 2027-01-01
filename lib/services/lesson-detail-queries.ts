import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { messageOf } from './lesson-summary-draft';

export type LessonDetail = {
  id: string;
  scheduledAt: string;
  status: string;
  /** Cancelled but charged like a held lesson. For staff eyes only. */
  isAbsenceBillable?: boolean;
  title: string | null;
  notes: string | null;
  /** Post-lesson message: for the teacher the draft if there is one; and when one was last sent. */
  summary: string | null;
  summarySentAt: string | null;
  /** `summary` is a text the student has not been sent. */
  isSummaryDraft?: boolean;
  lessonTeacherNumber: number | null;
  durationMinutes: number | null;
  format: string | null;
  teacherId: string;
  teacherName: string | null;
  studentId: string;
  studentName: string | null;
  studentEmail: string | null;
  studentLevel: string | null;
  studentColor: string | null;
  teacherColor: string | null;
  songs: {
    songId: string;
    title: string;
    author: string | null;
    key: string | null;
    status: string | null;
    /** This lesson's note on the song (`lesson_songs.notes`). */
    notes: string | null;
    releaseYear: number | null;
  }[];
};

/** One earlier lesson's take on a song — the "History" lines under a song. */
export type SongHistoryEntry = { date: string; status: string | null; notes: string | null };

export type LessonAssignment = {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
};

export type ContinuityLesson = {
  id: string;
  lessonTeacherNumber: number | null;
  scheduledAt: string;
  title: string | null;
  notes: string | null;
  status: string;
};

export async function getLessonDetail(lessonId: string): Promise<LessonDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select(
      'id, scheduled_at, status, absence_billable, title, notes, summary, summary_generated_at, summary_sent_at, lesson_summary_drafts(body, updated_at), lesson_teacher_number, duration_minutes, format, teacher_id, student_id, teacher:teacher_cards!lessons_teacher_id_fkey(full_name, avatar_color), student:profiles!lessons_student_id_fkey(full_name, email, skill_level, avatar_color), lesson_songs(song_id, status, notes, songs(title, author, key, release_year))'
    )
    .eq('id', lessonId)
    .is('deleted_at', null)
    // Unordered, a song dropped to the end of the page each time its stage or note was saved.
    .order('created_at', { referencedTable: 'lesson_songs' })
    .order('id', { referencedTable: 'lesson_songs' })
    .single();

  if (error) {
    // 22P02: the URL segment is not a UUID. A plain 404, not a database fault.
    if (error.code !== 'PGRST116' && error.code !== '22P02') {
      logger.warn('[lesson-detail-queries] error', { error: error.message, code: error.code });
    }
    return null;
  }

  const teacher = Array.isArray(data.teacher) ? data.teacher[0] : data.teacher;
  const student = Array.isArray(data.student) ? data.student[0] : data.student;
  const songs = (data.lesson_songs ?? [])
    .map((ls) => {
      const song = Array.isArray(ls.songs) ? ls.songs[0] : ls.songs;
      if (!song) return null;
      return {
        songId: ls.song_id as string,
        title: song.title as string,
        author: (song.author as string) ?? null,
        key: (song.key as string) ?? null,
        status: (ls.status as string) ?? null,
        notes: (ls.notes as string | null) ?? null,
        releaseYear: (song.release_year as number | null) ?? null,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);
  const message = messageOf(data);

  return {
    id: data.id as string,
    scheduledAt: data.scheduled_at as string,
    status: data.status as string,
    isAbsenceBillable: data.absence_billable as boolean,
    title: (data.title as string) ?? null,
    notes: (data.notes as string) ?? null,
    summary: message.text,
    summarySentAt: message.sentAt,
    isSummaryDraft: message.isDraft,
    lessonTeacherNumber: (data.lesson_teacher_number as number) ?? null,
    durationMinutes: (data.duration_minutes as number | null) ?? null,
    format: (data.format as string | null) ?? null,
    teacherId: data.teacher_id as string,
    teacherName: (teacher?.full_name as string) ?? null,
    studentId: data.student_id as string,
    studentName: (student?.full_name as string) ?? null,
    studentEmail: (student?.email as string) ?? null,
    studentLevel: (student?.skill_level as string | null) ?? null,
    studentColor: (student?.avatar_color as string | null) ?? null,
    teacherColor: (teacher?.avatar_color as string | null) ?? null,
    songs,
  };
}

/** Homework attached to this lesson (assignments whose lesson_id matches). */
export async function getLessonAssignments(lessonId: string): Promise<LessonAssignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('assignments')
    .select('id, title, due_date, status')
    .eq('lesson_id', lessonId)
    .is('deleted_at', null)
    .order('due_date', { ascending: true, nullsFirst: false });

  if (error) {
    logger.warn('[lesson-detail-queries] assignments error', {
      error: error.message,
      code: error.code,
    });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    dueDate: (row.due_date as string) ?? null,
    status: (row.status as string) ?? 'not_started',
  }));
}

/**
 * The latest lessons with the same student scheduled before this one (the
 * continuity card). Without the date bound it listed later lessons too (#3749).
 */
export async function getLessonContinuity(
  studentId: string,
  excludeLessonId: string,
  before: string,
  limit = 3
): Promise<ContinuityLesson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select('id, lesson_teacher_number, scheduled_at, title, notes, status')
    .eq('student_id', studentId)
    .neq('id', excludeLessonId)
    .lt('scheduled_at', before)
    .is('deleted_at', null)
    .order('scheduled_at', { ascending: false })
    .limit(limit);

  if (error) {
    logger.warn('[lesson-detail-queries] continuity error', {
      error: error.message,
      code: error.code,
    });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    lessonTeacherNumber: (row.lesson_teacher_number as number) ?? null,
    scheduledAt: row.scheduled_at as string,
    title: (row.title as string) ?? null,
    notes: (row.notes as string) ?? null,
    status: (row.status as string) ?? 'SCHEDULED',
  }));
}

export type LessonHistoryEntry = {
  id: string;
  changeType: string;
  label: string;
  changedAt: string;
  previousData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
};

function labelForLessonChange(changeType: string, newData: Record<string, unknown> | null): string {
  const status = (newData?.status as string | undefined) ?? null;
  if (changeType === 'created') return 'Created';
  if (changeType === 'status_changed' && status) {
    return `Status changed to ${status.replace(/_/g, ' ')}`;
  }
  return changeType.replace(/_/g, ' ');
}

export async function getLessonHistory(lessonId: string): Promise<LessonHistoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lesson_history')
    .select('id, change_type, previous_data, new_data, changed_at')
    .eq('lesson_id', lessonId)
    .order('changed_at', { ascending: false })
    .limit(10);

  if (error) {
    logger.warn('[lesson-detail-queries] history error', {
      error: error.message,
      code: error.code,
    });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    changeType: row.change_type as string,
    label: labelForLessonChange(
      row.change_type as string,
      row.new_data as Record<string, unknown> | null
    ),
    changedAt: row.changed_at as string,
    previousData: row.previous_data,
    newData: row.new_data,
  }));
}

/**
 * For each song in this lesson, the student's earlier lessons that covered it
 * (newest first, up to three) — date, stage reached and that lesson's note.
 */
export async function getLessonSongHistory(
  studentId: string,
  songIds: string[],
  before: string
): Promise<Record<string, SongHistoryEntry[]>> {
  if (songIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lesson_songs')
    .select('song_id, status, notes, lesson:lessons!inner(scheduled_at, student_id, deleted_at)')
    .in('song_id', songIds)
    .eq('lesson.student_id', studentId)
    .is('lesson.deleted_at', null)
    .lt('lesson.scheduled_at', before)
    .limit(200);
  if (error) {
    logger.warn('[lesson-detail-queries] song history error', { error: error.message });
    return {};
  }
  const out: Record<string, SongHistoryEntry[]> = {};
  for (const row of data ?? []) {
    const lesson = Array.isArray(row.lesson) ? row.lesson[0] : row.lesson;
    if (!lesson) continue;
    (out[row.song_id as string] ??= []).push({
      date: lesson.scheduled_at as string,
      status: (row.status as string | null) ?? null,
      notes: (row.notes as string | null) ?? null,
    });
  }
  for (const id of Object.keys(out)) {
    out[id] = out[id].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 3);
  }
  return out;
}
