'use server';

import {
  CREATED_ASSIGNMENT_SELECT,
  notifyAssignmentCreated,
  type CreatedAssignment,
} from '@/lib/services/assignment-created-notifier';
import { homeworkTitle, nextLessonDueDate } from '@/lib/services/lesson-quick-assign.helpers';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { Database } from '@/types/database.types';
import { z } from 'zod';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { LessonSongStatusEnum } from '@/schemas/LessonSchema';
import { guardTestAccountMutation, assertNotTestAccount } from '@/lib/auth/test-account-guard';

import { logger } from '@/lib/logger';
import { lessonEditableBy, loadLessonParties, canEditLesson } from '@/lib/access/lesson-access';

const songIdsSchema = z.array(z.string().uuid());
const lessonSongStatusSchema = LessonSongStatusEnum;
/** The song was taken off the lesson since the page was opened. */
const SONG_NOT_ON_LESSON = 'Song is not on this lesson';

export async function getAvailableSongs() {
  const supabase = await createClient();

  const { data, error } = await supabase.from('songs').select('id, title, author').order('title');

  if (error) {
    logger.error('Error fetching songs:', error);
    throw new Error('Failed to fetch songs');
  }

  return data;
}

export async function updateLessonSongs(lessonId: string, songIds: string[]) {
  const { profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  assertNotTestAccount(isDevelopment);

  const parsedLessonId = z.string().uuid().safeParse(lessonId);
  const parsedSongIds = songIdsSchema.safeParse(songIds);
  if (!parsedLessonId.success || !parsedSongIds.success) {
    throw new Error('Invalid lesson or song IDs');
  }

  const supabase = await createClient();
  if (!(await lessonEditableBy(supabase, { profileId, isAdmin, isTeacher }, lessonId))) {
    throw new Error('Lesson not found');
  }

  // Get current songs to calculate diff
  const { data: currentSongs, error: fetchError } = await supabase
    .from('lesson_songs')
    .select('song_id')
    .eq('lesson_id', lessonId);

  if (fetchError) {
    logger.error('Error fetching existing lesson songs:', fetchError);
    throw new Error('Failed to update lesson songs');
  }

  const currentSongIds = currentSongs.map((s) => s.song_id);

  const songsToAdd = songIds.filter((id) => !currentSongIds.includes(id));
  const songsToRemove = currentSongIds.filter((id) => !songIds.includes(id));

  // Delete removed songs
  if (songsToRemove.length > 0) {
    const { error: deleteError } = await supabase
      .from('lesson_songs')
      .delete()
      .eq('lesson_id', lessonId)
      .in('song_id', songsToRemove);

    if (deleteError) {
      logger.error('Error deleting removed lesson songs:', deleteError);
      throw new Error('Failed to update lesson songs');
    }
  }

  // Insert new songs
  if (songsToAdd.length > 0) {
    const { error: insertError } = await supabase.from('lesson_songs').insert(
      songsToAdd.map((songId) => ({
        lesson_id: lessonId,
        song_id: songId,
        status: 'to_learn',
      }))
    );

    if (insertError) {
      logger.error('Error inserting new lesson songs:', insertError);
      throw new Error('Failed to update lesson songs');
    }
  }

  revalidatePath(`/dashboard/lessons/${lessonId}`);
}

/**
 * Puts one song on the lesson and leaves the others alone. The page sends only
 * the song it adds: the list it shows can be older than the lesson.
 */
export async function addLessonSong(lessonId: string, songId: string) {
  const { profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  assertNotTestAccount(isDevelopment);

  if (!songIdsSchema.safeParse([lessonId, songId]).success) {
    throw new Error('Invalid lesson or song IDs');
  }

  const supabase = await createClient();
  if (!(await lessonEditableBy(supabase, { profileId, isAdmin, isTeacher }, lessonId))) {
    throw new Error('Lesson not found');
  }

  // Added from another page in the meantime, it keeps its stage and note.
  const { error } = await supabase
    .from('lesson_songs')
    .upsert(
      { lesson_id: lessonId, song_id: songId, status: 'to_learn' },
      { onConflict: 'lesson_id,song_id', ignoreDuplicates: true }
    );
  if (error) {
    logger.error('Error adding a lesson song:', error);
    throw new Error('Failed to update lesson songs');
  }

  revalidatePath(`/dashboard/lessons/${lessonId}`);
}

export async function updateLessonSongStatus(
  lessonId: string,
  songId: string,
  status: Database['public']['Enums']['lesson_song_status']
) {
  const { profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  assertNotTestAccount(isDevelopment);

  const parsed = z
    .object({
      lessonId: z.string().uuid(),
      songId: z.string().uuid(),
      status: lessonSongStatusSchema,
    })
    .safeParse({ lessonId, songId, status });
  if (!parsed.success) {
    throw new Error('Invalid lesson song status input');
  }

  const supabase = await createClient();
  if (!(await lessonEditableBy(supabase, { profileId, isAdmin, isTeacher }, lessonId))) {
    throw new Error('Lesson not found');
  }

  // An update that matches no row is not an error: read back what was changed.
  const { data: updated, error } = await supabase
    .from('lesson_songs')
    .update({ status })
    .eq('lesson_id', lessonId)
    .eq('song_id', songId)
    .select('id');

  if (error) {
    logger.error('Error updating lesson song status:', error);
    throw new Error('Failed to update lesson song status');
  }
  if (updated.length === 0) throw new Error(SONG_NOT_ON_LESSON);

  // Cascade to student_repertoire is handled by the DB trigger
  // fn_sync_lesson_song_to_repertoire (migration 20260222000001).

  revalidatePath(`/dashboard/lessons/${lessonId}`);
}

const lessonSongNotesSchema = z.object({
  lessonId: z.string().uuid(),
  songId: z.string().uuid(),
  notes: z.string().max(2000, 'Song notes cannot exceed 2000 characters'),
});

export async function updateLessonSongNotes(
  lessonId: string,
  songId: string,
  notes: string
): Promise<{ success: true } | { error: string }> {
  const { profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  assertNotTestAccount(isDevelopment);

  const parsed = lessonSongNotesSchema.safeParse({ lessonId, songId, notes });
  if (!parsed.success) {
    return { error: 'Invalid input for song notes' };
  }

  const supabase = await createClient();
  const viewer = { profileId, isAdmin, isTeacher };
  if (!(await lessonEditableBy(supabase, viewer, parsed.data.lessonId))) {
    return { error: 'Lesson not found' };
  }

  const { data: updated, error } = await supabase
    .from('lesson_songs')
    .update({ notes: parsed.data.notes })
    .eq('lesson_id', parsed.data.lessonId)
    .eq('song_id', parsed.data.songId)
    .select('id');

  if (error) {
    logger.error('Error updating lesson song notes:', error);
    return { error: 'Failed to save song notes' };
  }
  if (updated.length === 0) return { error: SONG_NOT_ON_LESSON };

  revalidatePath(`/dashboard/lessons/${lessonId}`);
  return { success: true };
}

export interface AssignableLesson {
  id: string;
  scheduled_at: string;
  title: string | null;
  student: {
    id: string;
    full_name: string | null;
  };
}

/**
 * Get lessons available for song assignment
 * Returns lessons from past 7 days + all future lessons
 * Ordered by date DESC (most recent first)
 */
export async function getAssignableLessons(): Promise<AssignableLesson[]> {
  const supabase = await createClient();

  // Calculate date 7 days ago
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const { data, error } = await supabase
    .from('lessons')
    .select(
      `
      id,
      scheduled_at,
      title,
      student:profiles!lessons_student_id_fkey (
        id,
        full_name
      )
    `
    )
    .gte('scheduled_at', sevenDaysAgo.toISOString())
    .order('scheduled_at', { ascending: false });

  if (error) {
    logger.error('Error fetching assignable lessons:', error);
    throw new Error('Failed to fetch lessons');
  }

  // Transform the data to match the expected type (student is an array from Supabase join)
  return (data || []).map((lesson) => ({
    id: lesson.id,
    scheduled_at: lesson.scheduled_at,
    title: lesson.title,
    student: Array.isArray(lesson.student) ? lesson.student[0] : lesson.student,
  })) as AssignableLesson[];
}

export async function quickAssignSongFromLesson(
  lessonId: string,
  songId: string,
  songTitle: string,
  studentId: string
): Promise<{ success: true; assignmentId: string } | { alreadyExists: true } | { error: string }> {
  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  if (!user || !profileId) return { error: 'Unauthorized' };

  const supabase = await createClient();
  // Homework goes to the student of a lesson the caller teaches, nobody else.
  const parties = await loadLessonParties(supabase, lessonId);
  if (!parties || parties.studentId !== studentId) return { error: 'Lesson not found' };
  if (!canEditLesson({ profileId, isAdmin, isTeacher }, parties)) {
    return { error: 'Lesson not found' };
  }

  const { data: existing } = await supabase
    .from('assignments')
    .select('id')
    .eq('lesson_id', lessonId)
    .eq('song_id', songId)
    .eq('student_id', studentId)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();

  if (existing) return { alreadyExists: true };

  const [dueDate, title] = await Promise.all([
    nextLessonDueDate(supabase, studentId),
    homeworkTitle(supabase, studentId, songTitle),
  ]);

  const { data, error } = await supabase
    .from('assignments')
    .insert({
      title,
      song_id: songId,
      student_id: studentId,
      teacher_id: profileId,
      lesson_id: lessonId,
      due_date: dueDate,
      status: 'not_started',
    })
    .select(CREATED_ASSIGNMENT_SELECT)
    .single();

  if (error) {
    logger.error('Failed to quick-assign song:', error);
    return { error: 'Failed to assign the song' };
  }

  const created = data as unknown as CreatedAssignment;
  await notifyAssignmentCreated(created);
  revalidatePath(`/dashboard/lessons/${lessonId}`);
  return { success: true, assignmentId: created.id };
}

export async function bulkAssignSongsFromLesson(
  lessonId: string,
  songs: { id: string; title: string }[],
  studentId: string
): Promise<{ created: number; skipped: number; failed: number }> {
  const counts = { created: 0, skipped: 0, failed: 0 };
  for (const song of songs) {
    const result = await quickAssignSongFromLesson(lessonId, song.id, song.title, studentId);
    if ('success' in result) counts.created++;
    else if ('alreadyExists' in result) counts.skipped++;
    else counts.failed++;
  }
  return counts;
}
