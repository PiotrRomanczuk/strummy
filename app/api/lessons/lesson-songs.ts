import { createLogger } from '@/lib/logger';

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

/**
 * Puts the songs the student does not have yet into their repertoire and returns
 * song id → repertoire id. `isFailed` when a step was refused; what could be read
 * is still returned, so the lesson gets as much as possible.
 */
async function linkRepertoire(
  supabase: SupabaseClientType,
  lessonId: string,
  songIds: string[]
) {
  const none = new Map<string, string>();
  const { data: lesson, error: lessonError } = await supabase
    .from('lessons')
    .select('student_id, teacher_id')
    .eq('id', lessonId)
    .single();
  if (failed('lesson', lessonId, lessonError)) return { isFailed: true, ids: none };
  if (!lesson?.student_id) return { isFailed: false, ids: none };

  const entries = songIds.map((songId) => ({
    student_id: lesson.student_id,
    song_id: songId,
    assigned_by: lesson.teacher_id,
    current_status: 'to_learn' as const,
  }));
  // ON CONFLICT DO NOTHING: songs already in the repertoire stay as they are.
  const { error: upsertError } = await supabase
    .from('student_repertoire')
    .upsert(entries, { onConflict: 'student_id,song_id', ignoreDuplicates: true });
  const isUpsertFailed = failed('repertoire', lessonId, upsertError);

  const { data, error } = await supabase
    .from('student_repertoire')
    .select('id, song_id')
    .eq('student_id', lesson.student_id)
    .in('song_id', songIds);
  const isReadFailed = failed('repertoire-read', lessonId, error);
  return {
    isFailed: isUpsertFailed || isReadFailed,
    ids: new Map((data ?? []).map((r) => [r.song_id, r.id])),
  };
}

export async function addSongsToLesson(
  supabase: SupabaseClientType,
  lessonId: string,
  songIds: string[]
): Promise<LessonSongsResult> {
  if (!songIds || songIds.length === 0) return {};

  const { isFailed, ids } = await linkRepertoire(supabase, lessonId, songIds);
  const lessonSongs = songIds.map((songId) => ({
    lesson_id: lessonId,
    song_id: songId,
    repertoire_id: ids.get(songId) || null,
  }));

  const { error } = await supabase.from('lesson_songs').insert(lessonSongs);
  const isInsertFailed = failed('insert', lessonId, error);
  return isFailed || isInsertFailed ? { error: LESSON_SONGS_NOT_SAVED } : {};
}
