import { createLogger, logger } from '@/lib/logger';

const log = createLogger('lesson-songs');

type SupabaseClientType = Awaited<
  ReturnType<typeof import('../../../lib/supabase/server').createClient>
>;

/** Fixed text: the database's message is logged, never returned. */
export const LESSON_SONGS_NOT_SAVED = 'Could not save the songs of the lesson';

export type LessonSongsResult = { error?: typeof LESSON_SONGS_NOT_SAVED };

type DbError = { code?: string } | null | undefined;

/** True when the step failed; logs which one. */
function failed(step: string, lessonId: string, error: DbError): boolean {
  if (error) log.error('Lesson songs step failed', { step, lessonId, code: error.code });
  return !!error;
}

/**
 * Changes the songs of a lesson to `newSongIds`. `openedSongIds` is the list the
 * caller started from, when it may be older than the lesson (an open form): then
 * only what was changed against it is added or removed.
 */
export async function handleLessonSongsUpdate(
  supabase: SupabaseClientType,
  lessonId: string,
  newSongIds: string[],
  openedSongIds?: string[]
): Promise<LessonSongsResult> {
  // 1. Get current songs
  const { data: currentSongs, error: readError } = await supabase
    .from('lesson_songs')
    .select('song_id')
    .eq('lesson_id', lessonId);
  // Not knowing what is there, neither add nor remove.
  if (failed('read', lessonId, readError)) return { error: LESSON_SONGS_NOT_SAVED };

  const currentSongIds = currentSongs?.map((s) => s.song_id) || [];

  // 2. Calculate diff
  const opened = openedSongIds ?? currentSongIds;
  const toDelete = currentSongIds.filter(
    (sid) => opened.includes(sid) && !newSongIds.includes(sid)
  );
  const toInsert = newSongIds.filter(
    (sid) => !opened.includes(sid) && !currentSongIds.includes(sid)
  );

  // 3. Insert first: a failed insert must leave the lesson's songs as they were.
  if (toInsert.length > 0) {
    const newRecords = toInsert.map((songId) => ({
      lesson_id: lessonId,
      song_id: songId,
      status: 'to_learn', // Default status — consistent with create path
    }));

    const { error } = await supabase.from('lesson_songs').insert(newRecords);
    if (failed('insert', lessonId, error)) return { error: LESSON_SONGS_NOT_SAVED };
  }

  // 4. Delete removed songs
  if (toDelete.length > 0) {
    const { error } = await supabase
      .from('lesson_songs')
      .delete()
      .eq('lesson_id', lessonId)
      .in('song_id', toDelete);
    if (failed('delete', lessonId, error)) return { error: LESSON_SONGS_NOT_SAVED };
  }

  return {};
}

export async function addSongsToLesson(
  supabase: SupabaseClientType,
  lessonId: string,
  songIds: string[]
) {
  if (!songIds || songIds.length === 0) return;

  // Get the lesson to find the student_id and teacher_id
  const { data: lesson } = await supabase
    .from('lessons')
    .select('student_id, teacher_id')
    .eq('id', lessonId)
    .single();

  // Auto-create student_repertoire entries for songs not already in repertoire
  if (lesson?.student_id) {
    const repertoireEntries = songIds.map((songId) => ({
      student_id: lesson.student_id,
      song_id: songId,
      assigned_by: lesson.teacher_id,
      current_status: 'to_learn' as const,
    }));

    // Use upsert with ON CONFLICT DO NOTHING to skip existing entries
    await supabase
      .from('student_repertoire')
      .upsert(repertoireEntries, { onConflict: 'student_id,song_id', ignoreDuplicates: true });
  }

  // Now get repertoire_ids for the lesson_songs links
  let repertoireMap = new Map<string, string>();
  if (lesson?.student_id) {
    const { data: repertoireData } = await supabase
      .from('student_repertoire')
      .select('id, song_id')
      .eq('student_id', lesson.student_id)
      .in('song_id', songIds);

    repertoireMap = new Map((repertoireData || []).map((r) => [r.song_id, r.id]));
  }

  const lessonSongs = songIds.map((songId) => ({
    lesson_id: lessonId,
    song_id: songId,
    repertoire_id: repertoireMap.get(songId) || null,
  }));

  const { error: songsError } = await supabase.from('lesson_songs').insert(lessonSongs);

  if (songsError) {
    logger.error('Error adding songs to lesson:', songsError);
  }
}
