import { loadLessonMessage } from './lesson-summary-draft';
import type { Admin } from './lesson-transcript-matching';
import { fail } from './lesson-transcript-matching';

/**
 * Reads behind `GET /api/lessons/brief`, on the admin client: the caller is an
 * API key, so the route checks "own student" first and `teacherId` (null for
 * an admin) limits lessons and assignments to that teacher's own.
 */
export type BriefScope = { studentId: string; teacherId: string | null; at: string };

export type LessonRow = {
  id: string;
  scheduled_at: string;
  title: string | null;
  notes: string | null;
  summary: string | null;
};
export type LessonSongRow = { song_id: string; status: string; notes: string | null };
export type AssignmentRow = {
  title: string | null;
  status: string;
  due_date: string | null;
  song_id: string | null;
};
export type PracticeRow = {
  song_id: string | null;
  duration_minutes: number | null;
  bpm_practiced: number | null;
};
export type ProgressRow = {
  song_id: string;
  part_label: string | null;
  tempo_percent: number | null;
  marked_at: string;
};
export type SongRow = { id: string; title: string; author: string | null };

const OPEN_ASSIGNMENT_LIMIT = 10;
const PROGRESS_ROWS = 50;

export async function previousLesson(admin: Admin, scope: BriefScope): Promise<LessonRow | null> {
  let query = admin
    .from('lessons')
    .select('id, scheduled_at, title, notes, summary')
    .eq('student_id', scope.studentId)
    .is('deleted_at', null)
    .neq('status', 'CANCELLED')
    .lt('scheduled_at', scope.at);
  if (scope.teacherId) query = query.eq('teacher_id', scope.teacherId);
  const { data, error } = await query.order('scheduled_at', { ascending: false }).limit(1);
  if (error) fail('brief: previous lesson', error.message);
  const lesson = data?.[0];
  if (!lesson) return null;
  // The brief is for the teacher, so an unsent message counts too.
  const message = await loadLessonMessage(admin, lesson.id);
  return { ...lesson, summary: message?.text ?? null };
}

export async function lessonSongs(admin: Admin, lessonId: string): Promise<LessonSongRow[]> {
  const { data, error } = await admin
    .from('lesson_songs')
    .select('song_id, status, notes')
    .eq('lesson_id', lessonId)
    .order('created_at', { ascending: true });
  if (error) fail('brief: lesson songs', error.message);
  return data ?? [];
}

export async function openAssignments(admin: Admin, scope: BriefScope): Promise<AssignmentRow[]> {
  let query = admin
    .from('assignments')
    .select('title, status, due_date, song_id')
    .eq('student_id', scope.studentId)
    .is('deleted_at', null)
    .not('status', 'in', '(completed,cancelled)');
  if (scope.teacherId) query = query.eq('teacher_id', scope.teacherId);
  const { data, error } = await query
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(OPEN_ASSIGNMENT_LIMIT);
  if (error) fail('brief: assignments', error.message);
  return data ?? [];
}

export async function practiceSince(
  admin: Admin,
  studentId: string,
  since: string,
  until: string
): Promise<PracticeRow[]> {
  const { data, error } = await admin
    .from('practice_sessions')
    .select('song_id, duration_minutes, bpm_practiced')
    .eq('student_id', studentId)
    .gte('created_at', since)
    .lt('created_at', until);
  if (error) fail('brief: practice', error.message);
  return data ?? [];
}

export async function recentProgress(
  admin: Admin,
  studentId: string,
  until: string
): Promise<ProgressRow[]> {
  const { data, error } = await admin
    .from('student_song_progress')
    .select('song_id, part_label, tempo_percent, marked_at')
    .eq('student_id', studentId)
    .lt('marked_at', until)
    .order('marked_at', { ascending: false })
    .limit(PROGRESS_ROWS);
  if (error) fail('brief: song progress', error.message);
  return data ?? [];
}

export async function privateNotes(admin: Admin, studentId: string): Promise<string | null> {
  const { data, error } = await admin
    .from('student_private_notes')
    .select('notes')
    .eq('profile_id', studentId)
    .maybeSingle();
  if (error) fail('brief: private notes', error.message);
  return data?.notes ?? null;
}

export async function songsById(admin: Admin, ids: string[]): Promise<Map<string, SongRow>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await admin.from('songs').select('id, title, author').in('id', unique);
  if (error) fail('brief: songs', error.message);
  return new Map((data ?? []).map((song) => [song.id, song]));
}
