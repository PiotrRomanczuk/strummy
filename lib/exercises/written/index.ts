import type { RepoExercise } from '../exercise.types';
import { capo } from './capo';
import { chordChange } from './chord-change';
import { fChord } from './f-chord';
import { majorMinor } from './major-minor';
import { palmMute } from './palm-mute';
import { strumming } from './strumming';
import { tuning } from './tuning';

/** Exercises written by hand, tab included, in the order of the recording path. */
export const writtenExercises: readonly RepoExercise[] = [
  tuning,
  chordChange,
  strumming,
  palmMute,
  fChord,
  majorMinor,
  capo,
];
