import type { ExerciseDraft, PatternExercise, RepoExercise } from './exercise.types';
import { chordDrafts } from './patterns-chords';
import { boxScaleDrafts } from './patterns-scales-box';
import { openScaleDrafts } from './patterns-scales-open';
import { techniqueDrafts } from './patterns-technique';
import { warmupDrafts } from './patterns-warmup';
import { renderTab } from './tab-render';
import { writtenExercises } from './written';

export type { PatternExercise, RepoExercise } from './exercise.types';

/** Every exercise with its structured notes, in stable order. */
export function exerciseDrafts(): ExerciseDraft[] {
  return [
    ...warmupDrafts(),
    ...openScaleDrafts(),
    ...boxScaleDrafts(),
    ...techniqueDrafts(),
    ...chordDrafts(),
  ];
}

export function patternExercises(): PatternExercise[] {
  return exerciseDrafts().map(({ key, title, topic, level, tempo, notes, chords, bars }) => ({
    key,
    title,
    topic,
    level,
    tempo,
    tab: renderTab(bars),
    notes,
    chords,
  }));
}

/** Every exercise the repo holds: what `scripts/backfill/2027-01-repo-exercises.ts` can load. */
export function repoExercises(): RepoExercise[] {
  return [...writtenExercises, ...patternExercises()];
}
