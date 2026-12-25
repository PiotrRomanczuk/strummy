'use server';

import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import {
  CreateRepertoireInputSchema,
  UpdateRepertoireInputSchema,
} from '@/schemas/StudentRepertoireSchema';
import { UUIDPattern } from '@/schemas/CommonSchema';
import { canStudentRemove } from '@/lib/services/repertoire.helpers';
import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';
import { createLogger } from '@/lib/logger';

const log = createLogger('repertoire-actions');

export async function getStudentRepertoireAction(
  studentId: string
): Promise<{ data: StudentRepertoireWithSong[] } | { error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  const { data, error } = await supabase
    .from('student_repertoire')
    .select(
      `
      *,
      song:songs!inner (
        id, title, author, level, key, capo_fret, strumming_pattern
      )
    `
    )
    .eq('student_id', studentId)
    .order('priority', { ascending: true })
    .order('sort_order', { ascending: true });

  if (error) {
    log.error('Failed to fetch repertoire', { studentId, error });
    return { error: error.message };
  }

  const mapped = (data || []).map((row) => ({
    ...row,
    song: Array.isArray(row.song) ? row.song[0] : row.song,
  })) as StudentRepertoireWithSong[];

  return { data: mapped };
}

export async function addSongToRepertoireAction(input: {
  student_id: string;
  song_id: string;
  preferred_key?: string | null;
  capo_fret?: number | null;
  custom_strumming?: string | null;
  teacher_notes?: string | null;
  priority?: string;
  assigned_by?: string;
  due_date?: string | null;
  goal_text?: string | null;
}): Promise<{ success: true; id: string } | { error: string }> {
  const { isDevelopment, profileId } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !profileId) {
    return { error: 'Unauthorized' };
  }

  const parsed = CreateRepertoireInputSchema.safeParse({
    ...input,
    // A profile id (FK → profiles). The auth id differs after an invite claim (#1079).
    assigned_by: input.assigned_by || profileId,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { data, error } = await supabase
    .from('student_repertoire')
    .insert(parsed.data)
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { error: 'This song is already in the student repertoire' };
    }
    log.error('Failed to add song to repertoire', { input, error });
    return { error: error.message };
  }

  revalidatePath(`/dashboard/users/${input.student_id}`);
  return { success: true, id: data.id };
}

const AssignSongToStudentsInputSchema = z.object({
  song_id: UUIDPattern,
  student_ids: z.array(UUIDPattern).min(1, 'Pick at least one student'),
  due_date: z.string().nullable().optional(),
  goal_text: z.string().max(500).nullable().optional(),
});

/**
 * Teacher/admin "quick assign" — assigns one song to several students at
 * once from the song detail page's sidebar. Uses upsert with
 * ignoreDuplicates so a student who already has this song in their
 * repertoire is silently skipped rather than failing the whole batch (the
 * `uq_student_repertoire (student_id, song_id)` constraint backs this).
 */
export async function assignSongToStudentsAction(input: {
  song_id: string;
  student_ids: string[];
  due_date?: string | null;
  goal_text?: string | null;
}): Promise<{ success: true; assignedCount: number } | { error: string }> {
  const { isDevelopment, profileId } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !profileId) {
    return { error: 'Unauthorized' };
  }

  const parsed = AssignSongToStudentsInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const rows = parsed.data.student_ids.map((student_id) => ({
    student_id,
    song_id: parsed.data.song_id,
    due_date: parsed.data.due_date ?? null,
    goal_text: parsed.data.goal_text ?? null,
    assigned_by: profileId, // FK → profiles, not the auth id (#1079)
  }));

  const { data, error } = await supabase
    .from('student_repertoire')
    .upsert(rows, { onConflict: 'student_id,song_id', ignoreDuplicates: true })
    .select('id');

  if (error) {
    log.error('Failed to assign song to students', { input, error });
    return { error: error.message };
  }

  revalidatePath(`/dashboard/songs/${parsed.data.song_id}`);
  for (const studentId of parsed.data.student_ids) {
    revalidatePath(`/dashboard/users/${studentId}`);
  }

  return { success: true, assignedCount: data?.length ?? 0 };
}

export async function updateRepertoireEntryAction(
  repertoireId: string,
  input: Record<string, unknown>
): Promise<{ success: true } | { error: string }> {
  const { isDevelopment, isAdmin, isTeacher } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  // Column-level guard: the RLS policy `sr_update_own_notes` does NOT restrict
  // columns, so a student caller is constrained here to notes + difficulty only.
  // Staff (admin/teacher) may edit any field, including a direct status override.
  const isStaff = isAdmin || isTeacher;
  if (!isStaff) {
    const STUDENT_ALLOWED_KEYS = ['student_notes', 'difficulty_rating'];
    const disallowed = Object.keys(input).filter((k) => !STUDENT_ALLOWED_KEYS.includes(k));
    if (disallowed.length > 0) {
      return {
        error: `You can only edit your notes and difficulty (rejected: ${disallowed.join(', ')})`,
      };
    }
  }

  const parsed = UpdateRepertoireInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const updateData: Record<string, unknown> = { ...parsed.data };

  // Auto-set timestamps based on status changes
  if (parsed.data.current_status === 'started' && !updateData.started_at) {
    updateData.started_at = new Date().toISOString();
  }
  if (parsed.data.current_status === 'mastered' && !updateData.mastered_at) {
    updateData.mastered_at = new Date().toISOString();
  }

  const { data: existing, error: fetchError } = await supabase
    .from('student_repertoire')
    .select('student_id')
    .eq('id', repertoireId)
    .single();

  if (fetchError || !existing) {
    return { error: 'Repertoire entry not found' };
  }

  // RLS refusing an update is not an error: it changes no row. Read the row back.
  const { data: updated, error } = await supabase
    .from('student_repertoire')
    .update(updateData)
    .eq('id', repertoireId)
    .select('id');

  if (error) {
    log.error('Failed to update repertoire entry', { repertoireId, code: error.code });
    return { error: 'Could not save the repertoire entry' };
  }
  if (!updated || updated.length === 0) {
    return { error: 'You cannot change this repertoire entry' };
  }

  revalidatePath(`/dashboard/users/${existing.student_id}`);
  return { success: true };
}

export async function removeFromRepertoireAction(
  repertoireId: string
): Promise<{ success: true } | { error: string }> {
  const { isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  // RLS refusing a delete is not an error: it removes no row. Ask for what was removed.
  const { data: removed, error } = await supabase
    .from('student_repertoire')
    .delete()
    .eq('id', repertoireId)
    .select('student_id');

  if (error) {
    log.error('Failed to remove from repertoire', { repertoireId, code: error.code });
    return { error: 'Could not remove the song from the repertoire' };
  }
  if (!removed || removed.length === 0) {
    return { error: 'Repertoire entry not found' };
  }

  revalidatePath(`/dashboard/users/${removed[0].student_id}`);
  return { success: true };
}

export async function addSongToNextLessonAction(
  studentId: string,
  songId: string
): Promise<
  | { success: true; lessonId: string; scheduledAt: string }
  | { alreadyInLesson: true; lessonId: string; scheduledAt: string }
  | { noLesson: true }
  | { error: string }
> {
  const { isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  // Find the next upcoming SCHEDULED lesson for this student
  const { data: lesson, error: lessonError } = await supabase
    .from('lessons')
    .select('id, scheduled_at')
    .eq('student_id', studentId)
    .eq('status', 'SCHEDULED')
    .gt('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .single();

  if (lessonError || !lesson) {
    return { noLesson: true };
  }

  // Check if the song is already in this lesson
  const { data: existing } = await supabase
    .from('lesson_songs')
    .select('id')
    .eq('lesson_id', lesson.id)
    .eq('song_id', songId)
    .single();

  if (existing) {
    return { alreadyInLesson: true, lessonId: lesson.id, scheduledAt: lesson.scheduled_at };
  }

  // Insert — DB trigger auto-creates/links student_repertoire entry
  const { error: insertError } = await supabase
    .from('lesson_songs')
    .insert({ lesson_id: lesson.id, song_id: songId });

  if (insertError) {
    log.error('Failed to add song to next lesson', { studentId, songId, error: insertError });
    return { error: insertError.message };
  }

  revalidatePath(`/dashboard/users/${studentId}`);
  revalidatePath(`/dashboard/lessons/${lesson.id}`);
  return { success: true, lessonId: lesson.id, scheduledAt: lesson.scheduled_at };
}

export async function searchSongsForRepertoireAction(
  query: string,
  studentId: string
): Promise<
  | {
      data: Array<{
        id: string;
        title: string;
        author: string;
        level: string | null;
        key: string | null;
        cover_image_url: string | null;
      }>;
    }
  | { error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  // First get songs already in repertoire to exclude them
  const { data: existing } = await supabase
    .from('student_repertoire')
    .select('song_id')
    .eq('student_id', studentId);

  const existingSongIds = (existing || []).map((e) => e.song_id);

  // Search songs
  const songQuery = supabase
    .from('songs')
    .select('id, title, author, level, key, cover_image_url')
    .is('deleted_at', null)
    .eq('is_draft', false)
    .order('created_at', { ascending: false });

  const { data: songs, error } = await songQuery;

  if (error) {
    log.error('Failed to search songs', { query, error });
    return { error: error.message };
  }

  // Filter out already-in-repertoire songs on the client
  const filtered = (songs || []).filter((s) => !existingSongIds.includes(s.id));
  return { data: filtered };
}

export interface SongProgressEntry {
  current_status: string;
  last_practiced_at: string | null;
  total_practice_minutes: number;
  self_rating: number | null;
}

export type SongProgressMap = Record<string, SongProgressEntry>;

/**
 * Lightweight action to fetch a student's repertoire progress as a map keyed by song_id.
 * Used by the lesson song selector to show progress indicators inline.
 */
export async function getStudentSongProgressAction(
  studentId: string
): Promise<{ progressMap: SongProgressMap } | { error: string }> {
  if (!studentId) return { progressMap: {} };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Unauthorized' };
  }

  const { data, error } = await supabase
    .from('student_repertoire')
    .select('song_id, current_status, last_practiced_at, total_practice_minutes, self_rating')
    .eq('student_id', studentId);

  if (error) {
    log.error('Failed to fetch song progress', { studentId, error });
    return { error: error.message };
  }

  const progressMap: SongProgressMap = {};
  for (const row of data || []) {
    progressMap[row.song_id] = {
      current_status: row.current_status,
      last_practiced_at: row.last_practiced_at,
      total_practice_minutes: row.total_practice_minutes,
      self_rating: row.self_rating,
    };
  }

  return { progressMap };
}

/**
 * Student marks a library song as "want to learn".
 *
 * Goes through the SECURITY DEFINER RPC rather than a direct insert: students
 * have no INSERT policy on `student_repertoire`, and the RPC is what pins the
 * new row to `to_learn` + the caller's own profile. Idempotent — re-marking an
 * existing song returns the entry unchanged rather than erroring, so a double
 * click is a no-op instead of a red toast.
 */
export async function addSongToMyRepertoireAction(
  songId: string
): Promise<
  | { success: true; entry: { status: string; addedByStudent: boolean; isRemovable: boolean } }
  | { error: string }
> {
  const { isDevelopment, isStudent } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  if (!isStudent) return { error: 'Only students can add songs to their own repertoire' };
  if (!UUIDPattern.safeParse(songId).success) return { error: 'Invalid song id' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('add_song_to_my_repertoire', { p_song_id: songId });

  if (error) {
    log.error('Failed to add song to own repertoire', { songId, error });
    return { error: 'Could not add this song right now' };
  }

  revalidatePath('/dashboard/repertoire');
  revalidatePath('/dashboard/songs');
  revalidatePath(`/dashboard/songs/${songId}`);

  return {
    success: true,
    entry: {
      status: data.current_status,
      addedByStudent: data.added_by_student,
      isRemovable: canStudentRemove(data),
    },
  };
}

/**
 * Student un-marks a song they added themselves.
 *
 * The RPC refuses once the song has moved past `to_learn` or accumulated
 * practice, and refuses outright for teacher-assigned rows — a student cannot
 * delete assigned work through this path.
 */
export async function removeSongFromMyRepertoireAction(
  songId: string
): Promise<{ success: true } | { error: string }> {
  const { isDevelopment, isStudent } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  if (!isStudent) return { error: 'Only students can edit their own repertoire' };
  if (!UUIDPattern.safeParse(songId).success) return { error: 'Invalid song id' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('remove_song_from_my_repertoire', { p_song_id: songId });

  if (error) {
    log.error('Failed to remove song from own repertoire', { songId, error });
    return { error: 'This song can no longer be removed' };
  }

  revalidatePath('/dashboard/repertoire');
  revalidatePath('/dashboard/songs');
  revalidatePath(`/dashboard/songs/${songId}`);

  return { success: true };
}
