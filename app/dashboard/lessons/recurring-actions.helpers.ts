import type { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { syncLessonCreation } from '@/lib/services/calendar-lesson-sync';
import type { LessonSaveWarning } from '@/schemas/LessonSchema';

const log = createLogger('recurring-lessons');

type Client = Awaited<ReturnType<typeof createClient>>;
type SeriesLesson = Omit<Parameters<typeof syncLessonCreation>[1], 'title'> & {
  title: string | null;
};

async function linkSongs(supabase: Client, lessons: SeriesLesson[], songIds: string[]) {
  const rows = lessons.flatMap((lesson) =>
    songIds.map((songId) => ({
      lesson_id: lesson.id,
      song_id: songId,
      status: 'to_learn' as const,
    }))
  );
  if (rows.length === 0) return true;
  const { error } = await supabase.from('lesson_songs').insert(rows);
  if (error) log.error('Songs of a lesson series not saved', { code: error.code });
  return !error;
}

/**
 * Puts the songs on every lesson of a saved series and the lessons in Google
 * Calendar. Neither takes the lessons back: the answer names what is missing.
 */
export async function finishSeries(
  supabase: Client,
  lessons: SeriesLesson[],
  songIds: string[] = []
): Promise<LessonSaveWarning[]> {
  const warnings: LessonSaveWarning[] = [];
  if (!(await linkSongs(supabase, lessons, songIds))) warnings.push('songs_not_saved');

  // syncLessonCreation never throws; without a connected calendar it does nothing.
  const synced = await Promise.all(
    lessons.map((lesson) => syncLessonCreation(supabase, { ...lesson, title: lesson.title ?? '' }))
  );
  if (synced.some((calendar) => calendar.failed)) warnings.push('calendar_not_updated');
  return warnings;
}
