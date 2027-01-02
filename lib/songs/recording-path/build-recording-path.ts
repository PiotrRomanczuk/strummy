import { normaliseSongText } from '@/lib/data-quality/song-checks';
import { RECORDING_KINDS, type RecordingKind } from '@/schemas/SongRecordingSchema';

import type {
  CatalogueSong,
  NumberedRecording,
  PathRecording,
  PathStep,
  PathStepView,
  RecordingPathLevel,
  RecordingPathView,
  StepState,
} from './recording-path.types';

/** What counts as a training recording of the whole thing; a hard part or a short does not. */
const PASSING_KINDS: readonly RecordingKind[] = ['full', 'slow'];

/** Without the spaces: an apostrophe becomes one, and "Heaven's" has to meet "Heavens". */
const songKey = (title: string, author: string | null) =>
  `song:${normaliseSongText(title)}|${normaliseSongText(author)}`.replaceAll(' ', '');

const keyOfStep = (step: PathStep) =>
  step.type === 'song'
    ? songKey(step.title, step.author)
    : `exercise:${step.exerciseKey ?? step.title}`;

/** The catalogue by what a step calls its song. Two copies of a song share a key, in the order given. */
const indexCatalogue = (catalogue: CatalogueSong[]) => {
  const index = new Map<string, CatalogueSong[]>();
  for (const song of catalogue) {
    const key = song.exerciseKey
      ? `exercise:${song.exerciseKey}`
      : songKey(song.title, song.author);
    index.set(key, [...(index.get(key) ?? []), song]);
  }
  return index;
};

const byAge = (a: PathRecording, b: PathRecording) => a.createdAt.localeCompare(b.createdAt);
const byKindThenAge = (a: PathRecording, b: PathRecording) =>
  RECORDING_KINDS.indexOf(a.kind) - RECORDING_KINDS.indexOf(b.kind) || byAge(a, b);

/** The recording with its number among those of one kind, as the song page counts them. */
const numbered = (recording: PathRecording, ofSong: PathRecording[]): NumberedRecording => {
  const same = ofSong.filter(({ kind }) => kind === recording.kind).sort(byAge);
  return { ...recording, number: same.length > 1 ? same.indexOf(recording) + 1 : null };
};

const stateOf = (
  step: PathStep,
  copies: CatalogueSong[],
  recordings: PathRecording[]
): StepState => {
  if (copies.length > 0) {
    return recordings.some(({ kind }) => PASSING_KINDS.includes(kind)) ? 'recorded' : 'ready';
  }
  if (step.type === 'song') return 'not_in_catalogue';
  return step.exerciseKey ? 'not_loaded' : 'not_written';
};

const viewOfStep = (
  step: PathStep,
  copies: CatalogueSong[],
  all: PathRecording[]
): PathStepView => {
  const recordings = all
    .filter(({ songId }) => copies.some(({ id }) => id === songId))
    .sort(byKindThenAge);
  return {
    key: keyOfStep(step),
    title: step.title,
    author: step.type === 'song' ? step.author : null,
    state: stateOf(step, copies, recordings),
    songId: recordings[0]?.songId ?? copies[0]?.id ?? null,
    recordings: recordings.map((recording) => numbered(recording, recordings)),
  };
};

const firstReady = (stages: RecordingPathView['stages']): RecordingPathView['next'] => {
  for (const [i, stage] of stages.entries()) {
    const step = stage.steps.find(({ state }) => state === 'ready');
    if (step) return { step, stageNumber: i + 1, stageTitle: stage.title };
  }
  return null;
};

/**
 * The path as the owner sees it: every step with its recordings, how far the level is and what to record next.
 * `catalogue` comes oldest first, so a song that is there twice sends a new recording to the older copy.
 */
export function buildRecordingPath(
  level: RecordingPathLevel,
  catalogue: CatalogueSong[],
  recordings: PathRecording[]
): RecordingPathView {
  const index = indexCatalogue(catalogue);
  const stages = level.stages.map(({ title, steps }) => ({
    title,
    steps: steps.map((step) => viewOfStep(step, index.get(keyOfStep(step)) ?? [], recordings)),
  }));

  const steps = stages.flatMap((stage) => stage.steps);
  const done = steps.filter(({ state }) => state === 'recorded').length;
  const onPath = new Set(steps.flatMap((step) => step.recordings.map(({ id }) => id)));
  const songs = new Map(catalogue.map((song) => [song.id, song]));

  return {
    levelId: level.id,
    stages,
    done,
    total: steps.length,
    percent: Math.round((done / steps.length) * 100),
    next: firstReady(stages),
    offPath: recordings
      .filter(({ id }) => !onPath.has(id))
      .flatMap((recording) => {
        const song = songs.get(recording.songId);
        if (!song) return [];
        const ofSong = recordings.filter(({ songId }) => songId === song.id);
        return [{ recording: numbered(recording, ofSong), title: song.title, author: song.author }];
      })
      .sort((a, b) => byAge(b.recording, a.recording)),
  };
}
