import { repoExercises, type RepoExercise } from '@/lib/exercises';

import {
  databaseToLoad,
  exercisesToLoad,
  planLoad,
  toRow,
  type ExistingExercise,
} from './repo-exercises-core';

const SCALE: RepoExercise = {
  key: 'scale-one',
  title: 'Gama pierwsza',
  topic: 'scales',
  level: 'beginner',
  tempo: 70,
  tab: 'e|-0-1-|\nB|-----|',
  notes: 'Graj równo.',
};
const TUNING: RepoExercise = {
  ...SCALE,
  key: 'tuning',
  title: 'Strojenie',
  topic: 'warmup',
  tempo: null,
  chords: 'Em, Am',
};

/** What the database holds after a load of this exercise. */
const loaded = (exercise: RepoExercise, changed: Record<string, unknown> = {}) =>
  ({
    ...toRow(exercise),
    id: `id-${exercise.key}`,
    deleted_at: null,
    ...changed,
  }) as ExistingExercise;
const plan = (existing: ExistingExercise[], exercises = [SCALE]) => planLoad(exercises, existing);

describe('the row of an exercise', () => {
  it('is a published library entry that says what it is and keeps its key', () => {
    expect(toRow(SCALE)).toEqual({
      exercise_key: 'scale-one',
      title: 'Gama pierwsza',
      level: 'beginner',
      tempo: 70,
      exercise_topic: 'scales',
      notes: 'Graj równo.',
      chords: null,
      tab_notation: 'e|-0-1-|\nB|-----|',
      author: 'Strummy',
      category: 'Ćwiczenia',
      is_draft: false,
    });
  });

  it('carries the chords to draw, and no tempo when there is nothing to count', () => {
    expect(toRow(TUNING)).toMatchObject({ chords: 'Em, Am', tempo: null });
  });
});

describe('planLoad', () => {
  it('adds an exercise the database does not have', () => {
    expect(plan([])).toEqual([{ kind: 'insert', key: 'scale-one', row: toRow(SCALE) }]);
  });

  it('finds an exercise by its key, never by its title', () => {
    expect(plan([loaded(SCALE, { exercise_key: 'other-key' })])[0].kind).toBe('insert');
  });

  it('leaves one that is the same alone', () => {
    expect(plan([loaded(SCALE)])).toEqual([{ kind: 'unchanged', key: 'scale-one' }]);
  });

  it('does not take a line ending or a trailing space the form adds for a difference', () => {
    const exercise = { ...SCALE, tab: 'e|-0-1-|\nB|-----|\nG|-----|' };
    const saved = loaded(exercise, {
      tab_notation: 'e|-0-1-|\r\nB|-----|\r\nG|-----|\r\n',
      notes: 'Graj równo. ',
    });
    expect(plan([saved], [exercise])[0].kind).toBe('unchanged');
  });

  it('does not take an empty field for a difference from one without a value', () => {
    expect(plan([loaded(SCALE, { chords: '' })])[0].kind).toBe('unchanged');
  });

  it.each([
    ['title', 'Moja gama', 'Gama pierwsza'],
    ['level', 'advanced', 'beginner'],
    ['tempo', 90, 70],
    ['exercise_topic', 'warmup', 'scales'],
    ['notes', 'Graj szybko.', 'Graj równo.'],
    ['chords', 'Em, C', 'Em, Am'],
    ['tab_notation', 'e|-0-3-|', 'e|-0-1-|\nB|-----|'],
  ])('offers the text of the repo when only the %s differs', (field, stored, inRepo) => {
    const exercise = { ...SCALE, chords: 'Em, Am' };
    const [action] = plan([loaded(exercise, { [field]: stored })], [exercise]);
    expect(action).toEqual({
      kind: 'differs',
      key: 'scale-one',
      id: 'id-scale-one',
      patch: { [field]: inRepo },
    });
  });

  it('names everything that differs, and carries only that', () => {
    const edited = loaded(SCALE, { title: 'Moja gama', tempo: 90 });
    expect(plan([edited])).toEqual([
      {
        kind: 'differs',
        key: 'scale-one',
        id: 'id-scale-one',
        patch: { title: 'Gama pierwsza', tempo: 70 },
      },
    ]);
  });

  it('sees a change inside the tab: a fret, a space before a line, the first one too', () => {
    const fret = loaded(SCALE, { tab_notation: 'e|-0-3-|\nB|-----|' });
    const indent = loaded(SCALE, { tab_notation: 'e|-0-1-|\n B|-----|' });
    const firstLine = loaded(SCALE, { tab_notation: ' e|-0-1-|\nB|-----|' });
    for (const saved of [fret, indent, firstLine]) {
      expect(plan([saved])[0]).toMatchObject({ patch: { tab_notation: SCALE.tab } });
    }
  });

  it('sees a wider gap in the count above a tab', () => {
    const counted = { ...SCALE, tab: '  1 &\ne|-0-1-|' };
    const saved = loaded(counted, { tab_notation: '  1  &\ne|-0-1-|' });
    expect(plan([saved], [counted])[0].kind).toBe('differs');
  });

  it('does not publish again what somebody took back to a draft, nor undo its category', () => {
    const moved = loaded(SCALE, { is_draft: true, category: 'Rock', author: 'Ktoś' });
    expect(plan([moved])[0].kind).toBe('unchanged');
  });

  it('leaves a deleted exercise deleted, also when its text differs', () => {
    const deleted = loaded(SCALE, { deleted_at: '2027-01-02T10:00:00Z', title: 'Inna' });
    expect(plan([deleted])).toEqual([{ kind: 'deleted', key: 'scale-one' }]);
  });

  it('plans every exercise, in the order of the repo', () => {
    const kinds = planLoad([TUNING, SCALE], [loaded(SCALE)]).map(({ kind, key }) => [key, kind]);
    expect(kinds).toEqual([
      ['tuning', 'insert'],
      ['scale-one', 'unchanged'],
    ]);
  });
});

describe('databaseToLoad', () => {
  const env = (url?: string) => ({
    NEXT_PUBLIC_SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: 'made-up',
  });

  it('is the one the environment names', () => {
    const dev = { url: 'http://192.168.1.75:55321', key: 'made-up' };
    expect(databaseToLoad(env(dev.url), false)).toEqual(dev);
  });

  it('is never production unless it is asked for by name', () => {
    const production = 'http://192.168.1.75:54321';
    expect(() => databaseToLoad(env(production), false)).toThrow(
      /^Without --production the loader/
    );
    expect(databaseToLoad(env(production), true).url).toBe(production);
  });

  it('has no default', () => {
    expect(() => databaseToLoad(env(), true)).toThrow('NEXT_PUBLIC_SUPABASE_URL');
  });
});

describe('exercisesToLoad', () => {
  it('takes the exercises of the recording path, in its order', () => {
    expect(exercisesToLoad(false).map(({ key }) => key)).toEqual([
      'tuning-tuner-then-by-ear',
      'arpeggio-pattern-em-bass-32123',
      'chord-change-g-c-d',
      'strumming-eighths-em-d-du-udu',
      'palm-mute-power-chords-e5-g5-f5',
      'f-chord-fmaj7-small-f-barre',
      'ear-major-minor-pairs-e-a-d',
      'capo-same-shapes-different-frets',
      'major-scale-c-open',
    ]);
  });

  it('takes everything the repo holds when asked to', () => {
    expect(exercisesToLoad(true)).toEqual(repoExercises());
  });
});
