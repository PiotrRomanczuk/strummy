import type { RecordingKind } from '@/schemas/SongRecordingSchema';

/** One thing to record. A song is named by title and author: its id differs between the databases. */
export type PathStep =
  | { type: 'song'; title: string; author: string }
  /** `exerciseKey` is the key in `lib/exercises`; null while nobody has written the exercise. */
  | { type: 'exercise'; title: string; exerciseKey: string | null };

export interface RecordingPathLevel {
  id: 'beginner';
  stages: { title: string; steps: PathStep[] }[];
}

/** A row of `songs`, which holds songs and exercises alike. */
export interface CatalogueSong {
  id: string;
  title: string;
  author: string | null;
  exerciseKey: string | null;
}

/** A row of `song_recordings`. */
export interface PathRecording {
  id: string;
  songId: string;
  kind: RecordingKind;
  url: string;
  createdAt: string;
}

/** `number` tells several recordings of one kind apart, oldest first; null for the only one of its kind. */
export interface NumberedRecording extends PathRecording {
  number: number | null;
}

/** The last three wait for something: the exercise, its loading into this database, the song. */
export type StepState = 'recorded' | 'ready' | 'not_written' | 'not_loaded' | 'not_in_catalogue';

export interface PathStepView {
  key: string;
  title: string;
  /** Null for an exercise. */
  author: string | null;
  state: StepState;
  /** Where a new recording goes; null while the step waits. */
  songId: string | null;
  recordings: NumberedRecording[];
}

export interface RecordingPathView {
  levelId: RecordingPathLevel['id'];
  stages: { title: string; steps: PathStepView[] }[];
  done: number;
  total: number;
  percent: number;
  /** The first step that can be recorded now. */
  next: { step: PathStepView; stageNumber: number; stageTitle: string } | null;
  /** Recordings of songs that are not on the path, newest first. */
  offPath: { recording: NumberedRecording; title: string; author: string | null }[];
}
