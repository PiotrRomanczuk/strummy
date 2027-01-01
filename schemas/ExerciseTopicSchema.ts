import * as z from 'zod';

/**
 * Topics of an exercise (a `songs` row with category "Ćwiczenia"), stored in
 * `songs.exercise_topic`. The database holds the same closed set in the CHECK
 * `songs_exercise_topic_check`; a new value needs a migration and an entry
 * here; `songs-exercise-fields.rls.test.ts` fails when a topic listed here is
 * missing from the database.
 */
export const EXERCISE_TOPICS = [
  'warmup',
  'scales',
  'chords_rhythm',
  'blues',
  'licks',
  'etudes',
  'technique',
  'styles',
] as const;

export const ExerciseTopicSchema = z.enum(EXERCISE_TOPICS);
export type ExerciseTopic = z.infer<typeof ExerciseTopicSchema>;

/**
 * Stable slug of an exercise kept in the repo (`songs.exercise_key`): lower-case
 * letters and digits in groups joined by single hyphens, at most 80 characters. Same rule as the
 * CHECK `songs_exercise_key_format_check`.
 */
export const ExerciseKeySchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
