import type { NoteName } from '@/lib/music-theory/notes';
import type { DifficultyLevel } from '@/schemas/CommonSchema';
import type { ExerciseTopic } from '@/schemas/ExerciseTopicSchema';

export type ExerciseLevel = Exclude<DifficultyLevel, 'starter'>;

export type PatternExercise = {
  /** Stable slug, see `ExerciseKeySchema`. `posN` in a key is a fret position. */
  key: string;
  title: string;
  topic: ExerciseTopic;
  level: ExerciseLevel;
  /** Starting tempo in BPM. */
  tempo: number;
  /** Six-line text tab, high e on top. */
  tab: string;
  notes: string;
  /** Chords whose diagrams stand beside the tab, written as in `songs.chords`. */
  chords?: string;
};

/** Any exercise the repo holds, as it goes into `songs`. */
export type RepoExercise = Omit<PatternExercise, 'tempo'> & {
  /** Null when there is nothing to count. */
  tempo: number | null;
};

/** One fretted note. `string` follows STANDARD_TUNING: 0 = low E, 5 = high e. */
export type TabNote = {
  string: number;
  fret: number;
  /** Reached from the previous note by hammer-on or pull-off. */
  link?: 'h' | 'p';
};

/** Notes played one after another. */
export type Bar = readonly TabNote[];

/** The scale an exercise claims to practise. */
export type ScaleClaim = {
  root: NoteName;
  scaleKey: string;
  /** Scale degree of the first note, 0 = root. */
  startDegree: number;
};

/** An exercise before its tab is rendered, keeping the structured notes. */
export type ExerciseDraft = Omit<PatternExercise, 'tab'> & {
  bars: readonly Bar[];
  scale?: ScaleClaim;
};
