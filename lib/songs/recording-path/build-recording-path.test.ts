import type { RecordingKind } from '@/schemas/SongRecordingSchema';

import { buildRecordingPath } from './build-recording-path';
import type { CatalogueSong, PathRecording, RecordingPathLevel } from './recording-path.types';

const LEVEL: RecordingPathLevel = {
  id: 'beginner',
  stages: [
    {
      title: 'Akordy otwarte',
      steps: [
        { type: 'exercise', title: 'Rozkład akordu Em', exerciseKey: 'arpeggio-em' },
        { type: 'song', title: 'Zawsze tam gdzie Ty', author: 'Lady Pank' },
      ],
    },
    {
      title: 'Zmiany akordów',
      steps: [
        { type: 'exercise', title: 'Zmiana G–C–D', exerciseKey: null },
        { type: 'song', title: "Knockin' on Heaven's Door", author: 'Bob Dylan' },
      ],
    },
  ],
};

const song = (id: string, title: string, author: string | null): CatalogueSong => ({
  id,
  title,
  author,
  exerciseKey: null,
});
const EXERCISE: CatalogueSong = {
  id: 'em',
  title: 'Rozkład akordu Em: bas i struny 3-2-1-2-3',
  author: null,
  exerciseKey: 'arpeggio-em',
};
const LADY_PANK = song('lady-pank', 'Zawsze tam gdzie Ty', 'Lady Pank');
const DYLAN = song('dylan', "Knockin' on Heaven's Door", 'Bob Dylan');
const HALLELUJAH = song('hallelujah', 'Hallelujah', 'Leonard Cohen');
const CATALOGUE = [EXERCISE, LADY_PANK, DYLAN];

const recording = (
  songId: string,
  kind: RecordingKind,
  createdAt = '2027-01-05T18:00:00Z'
): PathRecording => ({
  id: `${songId}-${kind}-${createdAt}`,
  songId,
  kind,
  url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
  createdAt,
});

/** The path as [title, state] pairs, in order. */
const statesOf = (catalogue: CatalogueSong[], recordings: PathRecording[] = []) =>
  Object.fromEntries(
    buildRecordingPath(LEVEL, catalogue, recordings)
      .stages.flatMap(({ steps }) => steps)
      .map(({ title, state }) => [title, state])
  );
const stepOf = (title: string, catalogue: CatalogueSong[], recordings: PathRecording[]) =>
  buildRecordingPath(LEVEL, catalogue, recordings)
    .stages.flatMap(({ steps }) => steps)
    .find((step) => step.title === title);

describe('what passes a step', () => {
  it.each(['full', 'slow'] as const)('a recording of the kind "%s" does', (kind) => {
    const step = stepOf('Zawsze tam gdzie Ty', CATALOGUE, [recording('lady-pank', kind)]);
    expect(step).toMatchObject({ state: 'recorded', songId: 'lady-pank' });
  });

  it.each(['fragment', 'short'] as const)('"%s" is listed and does not', (kind) => {
    const step = stepOf('Zawsze tam gdzie Ty', CATALOGUE, [recording('lady-pank', kind)]);
    expect(step?.state).toBe('ready');
    expect(step?.recordings.map((item) => item.kind)).toEqual([kind]);
  });

  it('lists the whole song first, then the other kinds, each from the oldest', () => {
    const step = stepOf('Zawsze tam gdzie Ty', CATALOGUE, [
      recording('lady-pank', 'short', '2027-01-01T10:00:00Z'),
      recording('lady-pank', 'full', '2027-01-09T10:00:00Z'),
      recording('lady-pank', 'slow', '2027-01-02T10:00:00Z'),
      recording('lady-pank', 'full', '2027-01-03T10:00:00Z'),
    ]);
    expect(step?.recordings.map(({ kind, createdAt }) => [kind, createdAt.slice(0, 10)])).toEqual([
      ['full', '2027-01-03'],
      ['full', '2027-01-09'],
      ['slow', '2027-01-02'],
      ['short', '2027-01-01'],
    ]);
  });
});

describe('why a step waits', () => {
  it('names the reason: not written, not loaded, not in the catalogue', () => {
    expect(statesOf([DYLAN])).toEqual({
      'Rozkład akordu Em': 'not_loaded',
      'Zawsze tam gdzie Ty': 'not_in_catalogue',
      'Zmiana G–C–D': 'not_written',
      "Knockin' on Heaven's Door": 'ready',
    });
  });

  it('gives a waiting step nowhere to hang a recording', () => {
    expect(stepOf('Zmiana G–C–D', CATALOGUE, [])).toMatchObject({ songId: null, recordings: [] });
  });
});

describe('finding the song', () => {
  it.each([
    'KNOCKIN’ ON HEAVEN’S DOOR',
    "Knockin on Heaven's Door",
    "Knockin' on Heavens Door",
    "Knóckin' on Heaven's Door",
  ])('reads past capitals, accents and apostrophes: %s', (title) => {
    expect(statesOf([song('a', title, 'BOB DYLAN')])["Knockin' on Heaven's Door"]).toBe('ready');
  });

  it('does not take the same title by someone else', () => {
    const catalogue = [
      song('a', "Knockin' on Heaven's Door", "Guns N' Roses"),
      song('b', "Knockin' on Heaven's Door", null),
    ];
    expect(statesOf(catalogue)["Knockin' on Heaven's Door"]).toBe('not_in_catalogue');
  });

  it('does not take a song that only shares the title of an exercise', () => {
    const catalogue = [song('a', 'Rozkład akordu Em', null)];
    expect(statesOf(catalogue)['Rozkład akordu Em']).toBe('not_loaded');
  });

  it('with two copies counts a recording on either, and adds to the copy that has one', () => {
    const catalogue = [DYLAN, song('dylan-2', "Knockin on Heaven's Door", 'Bob Dylan')];
    const title = "Knockin' on Heaven's Door";

    expect(stepOf(title, catalogue, [recording('dylan-2', 'full')])).toMatchObject({
      state: 'recorded',
      songId: 'dylan-2',
    });
    expect(stepOf(title, catalogue, [])).toMatchObject({ state: 'ready', songId: 'dylan' });
  });
});

describe('the whole level', () => {
  it('counts every step, also the ones that wait', () => {
    const path = buildRecordingPath(LEVEL, CATALOGUE, [recording('dylan', 'full')]);
    expect(path).toMatchObject({ levelId: 'beginner', done: 1, total: 4, percent: 25 });
  });

  it('rounds the percentage', () => {
    const steps = [LADY_PANK, DYLAN, HALLELUJAH].map(({ title, author }) => ({
      type: 'song' as const,
      title,
      author: author ?? '',
    }));
    const level: RecordingPathLevel = { id: 'beginner', stages: [{ title: 'Three', steps }] };
    const percentOf = (...songIds: string[]) =>
      buildRecordingPath(
        level,
        [LADY_PANK, DYLAN, HALLELUJAH],
        songIds.map((id) => recording(id, 'full'))
      ).percent;
    expect(percentOf('dylan')).toBe(33);
    expect(percentOf('dylan', 'hallelujah')).toBe(67);
  });

  it('points at the first step that can be recorded, with its stage', () => {
    const next = (recordings: PathRecording[], catalogue = CATALOGUE) =>
      buildRecordingPath(LEVEL, catalogue, recordings).next;

    expect(next([])).toMatchObject({
      stageNumber: 1,
      stageTitle: 'Akordy otwarte',
      step: { title: 'Rozkład akordu Em', songId: 'em' },
    });
    // Recorded, recorded, not written: the next one is the last step.
    expect(next([recording('em', 'slow'), recording('lady-pank', 'full')])).toMatchObject({
      stageNumber: 2,
      stageTitle: 'Zmiany akordów',
      step: { songId: 'dylan' },
    });
  });

  it('points nowhere when only waiting steps are left', () => {
    const recordings = ['em', 'lady-pank', 'dylan'].map((id) => recording(id, 'full'));
    const path = buildRecordingPath(LEVEL, CATALOGUE, recordings);
    expect(path).toMatchObject({ next: null, done: 3, total: 4 });
  });
});

describe('several recordings of one kind', () => {
  /** [kind, day, number] of each recording. */
  const read = (recordings: { kind: string; createdAt: string; number: number | null }[]) =>
    recordings.map(({ kind, createdAt, number }) => [kind, createdAt.slice(8, 10), number]);

  it('are numbered on a step, oldest first; one of its kind has no number', () => {
    const step = stepOf("Knockin' on Heaven's Door", CATALOGUE, [
      recording('dylan', 'fragment', '2027-01-04T10:00:00Z'),
      recording('dylan', 'full', '2027-01-03T10:00:00Z'),
      recording('dylan', 'fragment', '2027-01-02T10:00:00Z'),
    ]);
    expect(read(step.recordings)).toEqual([
      ['full', '03', null],
      ['fragment', '02', 1],
      ['fragment', '04', 2],
    ]);
  });

  it('are numbered per song off the path, where the newest comes first', () => {
    const path = buildRecordingPath(
      LEVEL,
      [...CATALOGUE, HALLELUJAH, song('zombie', 'Zombie', 'The Cranberries')],
      [
        recording('hallelujah', 'short', '2027-01-04T10:00:00Z'),
        recording('zombie', 'short', '2027-01-03T10:00:00Z'),
        recording('hallelujah', 'short', '2027-01-02T10:00:00Z'),
      ]
    );
    expect(read(path.offPath.map((item) => item.recording))).toEqual([
      ['short', '04', 2],
      ['short', '03', null],
      ['short', '02', 1],
    ]);
  });
});

describe('recordings off the path', () => {
  it('are listed with their song, newest first, and pass nothing', () => {
    const path = buildRecordingPath(
      LEVEL,
      [...CATALOGUE, HALLELUJAH],
      [
        recording('hallelujah', 'short', '2027-01-02T10:00:00Z'),
        recording('dylan', 'full', '2027-01-04T10:00:00Z'),
        recording('hallelujah', 'full', '2027-01-03T10:00:00Z'),
      ]
    );
    expect(path.offPath).toEqual([
      expect.objectContaining({
        title: 'Hallelujah',
        author: 'Leonard Cohen',
        recording: expect.objectContaining({ kind: 'full' }),
      }),
      expect.objectContaining({ recording: expect.objectContaining({ kind: 'short' }) }),
    ]);
    expect(path.done).toBe(1);
  });

  it('leave out a song that is no longer in the catalogue', () => {
    const path = buildRecordingPath(LEVEL, CATALOGUE, [recording('deleted', 'full')]);
    expect(path).toMatchObject({ offPath: [], done: 0 });
  });
});
