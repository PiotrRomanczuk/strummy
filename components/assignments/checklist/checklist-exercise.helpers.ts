import type { SongOption } from '@/lib/services/lesson-form-data';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';
import { NO_RECORDING_CATEGORIES } from '@/schemas/SongLinkSchema';

const ITEM_TEXT_MAX = 200;

/** The songs a checklist item may link to: the exercises in the library. */
export const exerciseOptions = (songs: SongOption[]): SongOption[] =>
  songs.filter((song) => song.category === NO_RECORDING_CATEGORIES.exercise);

const titleText = (exercises: SongOption[], id: string | undefined): string | undefined =>
  exercises.find((exercise) => exercise.id === id)?.title.slice(0, ITEM_TEXT_MAX);

/**
 * Link an item to an exercise, or unlink it with `null` (the key is removed,
 * not blanked). The item takes the exercise title when it has no text of its
 * own: blank, or still the title of the previously linked exercise.
 */
export const withExercise = (
  item: ChecklistItem,
  songId: string | null,
  exercises: SongOption[] = []
): ChecklistItem => {
  if (!songId) {
    const unlinked = { ...item };
    delete unlinked.song_id;
    return unlinked;
  }
  const current = item.text.trim();
  const isAutoText = !current || current === titleText(exercises, item.song_id)?.trim();
  const text = isAutoText ? (titleText(exercises, songId) ?? item.text) : item.text;
  return { ...item, song_id: songId, text };
};
