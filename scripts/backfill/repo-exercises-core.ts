/**
 * Pure part of the exercise loader: exercises of the repo (`lib/exercises`) → rows of `songs`, and what
 * a load would change in a database that may already hold some of them. No I/O here.
 */
import { repoExercises, type RepoExercise } from '@/lib/exercises';
import { BEGINNER_PATH } from '@/lib/songs/recording-path/beginner-path';
import { assertNotProductionUrl } from '@/lib/testing/rls/env';
import { NO_RECORDING_CATEGORIES } from '@/schemas/SongLinkSchema';

/** The text of an exercise. All of it can be edited in the app, so a load compares it field by field. */
export const CONTENT_FIELDS = [
  'title',
  'level',
  'tempo',
  'exercise_topic',
  'notes',
  'chords',
  'tab_notation',
] as const;

type Content = Record<(typeof CONTENT_FIELDS)[number], string | number | null>;

/** Author, category and being published are set once; whoever changes them in the app keeps the change. */
export type ExerciseRow = Content & {
  exercise_key: string;
  author: string;
  category: string;
  is_draft: false;
};

export type ExistingExercise = Content & {
  id: string;
  exercise_key: string;
  deleted_at: string | null;
};

export type LoadAction =
  | { kind: 'insert'; key: string; row: ExerciseRow }
  | { kind: 'unchanged'; key: string }
  /** Deleted in the app: it stays deleted, and its key stays taken. */
  | { kind: 'deleted'; key: string }
  /** Edited in the app or changed in the repo since the last load; `patch` is the repo's version. */
  | { kind: 'differs'; key: string; id: string; patch: Partial<Content> };

/** The database the environment names. There is no default, and production has to be asked for by name. */
export function databaseToLoad(
  env: Record<string, string | undefined>,
  isProductionMeant: boolean
): { url: string; key: string } {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
  if (!isProductionMeant) assertNotProductionUrl(url, 'Without --production the loader');
  return { url, key };
}

/** The exercises the recording path asks for, in its order; with `all`, everything the repo holds. */
export function exercisesToLoad(all: boolean): RepoExercise[] {
  const exercises = repoExercises();
  if (all) return exercises;
  return BEGINNER_PATH.stages
    .flatMap(({ steps }) => steps)
    .flatMap((step) =>
      step.type === 'exercise' ? exercises.filter(({ key }) => key === step.exerciseKey) : []
    );
}

export function toRow(exercise: RepoExercise): ExerciseRow {
  return {
    exercise_key: exercise.key,
    title: exercise.title,
    level: exercise.level,
    tempo: exercise.tempo,
    exercise_topic: exercise.topic,
    notes: exercise.notes,
    chords: exercise.chords ?? null,
    tab_notation: exercise.tab,
    author: 'Strummy',
    category: NO_RECORDING_CATEGORIES.exercise,
    is_draft: false,
  };
}

/** A form saves CRLF, a space at the end or an empty text for no value; none of them is an edit. */
const comparable = (value: string | number | null) =>
  String(value ?? '')
    .replace(/\r\n/g, '\n')
    .trimEnd();

function planOne(row: ExerciseRow, existing: ExistingExercise | undefined): LoadAction {
  const key = row.exercise_key;
  if (!existing) return { kind: 'insert', key, row };
  if (existing.deleted_at) return { kind: 'deleted', key };
  const changed = CONTENT_FIELDS.filter(
    (field) => comparable(row[field]) !== comparable(existing[field])
  );
  if (changed.length === 0) return { kind: 'unchanged', key };
  const patch: Partial<Content> = Object.fromEntries(changed.map((field) => [field, row[field]]));
  return { kind: 'differs', key, id: existing.id, patch };
}

/** What a load would do with each exercise, in the order given. It knows them by key alone. */
export function planLoad(exercises: RepoExercise[], existing: ExistingExercise[]): LoadAction[] {
  const byKey = new Map(existing.map((song) => [song.exercise_key, song]));
  return exercises.map((exercise) => planOne(toRow(exercise), byKey.get(exercise.key)));
}
