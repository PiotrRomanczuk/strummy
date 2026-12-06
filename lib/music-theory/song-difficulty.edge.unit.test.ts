import {
  DIFFICULTY_FILTERS,
  EASY_CHANGES_MAX_PER_BAR,
  isDifficultyFilter,
  matchesDifficulty,
  NO_BARRE_MAX_SHARE,
  STEADY_STRUM_MAX_OFF_BEAT,
  STEADY_STRUM_MAX_SIXTEENTHS,
  suggestedLevel,
  type SongDifficultyMetrics,
} from './song-difficulty';

const NONE: SongDifficultyMetrics = {
  barreShare: null,
  chordChangesPerBar: null,
  strumOffBeat: null,
  strumSixteenths: null,
  chordCount: null,
};
const metrics = (over: Partial<SongDifficultyMetrics>): SongDifficultyMetrics => ({
  ...NONE,
  ...over,
});

describe('isDifficultyFilter edge cases (the pure part of the ?difficulty= parsing)', () => {
  it.each([
    '',
    ' ',
    ' no_barre',
    'no_barre ',
    'NO_BARRE',
    'No_Barre',
    'no-barre',
    'no_barre,easy_changes',
    '__proto__',
    'constructor',
    'toString',
    'undefined',
    'null',
    'nó_barre',
    '😀',
    'x'.repeat(10_000),
  ])('rejects %p', (value) => {
    expect(isDifficultyFilter(value)).toBe(false);
  });

  it('accepts exactly the listed filters, each of them', () => {
    expect(DIFFICULTY_FILTERS.every(isDifficultyFilter)).toBe(true);
    expect(DIFFICULTY_FILTERS).toHaveLength(3);
  });
});

describe('matchesDifficulty boundaries', () => {
  it.each([
    ['0', 0, true],
    ['exactly at the limit', NO_BARRE_MAX_SHARE, true],
    ['just above the limit', NO_BARRE_MAX_SHARE + 1e-9, false],
    ['1', 1, false],
    ['NaN', Number.NaN, false],
    ['Infinity', Number.POSITIVE_INFINITY, false],
  ])('no_barre with barre share %s', (_name, barreShare, expected) => {
    expect(matchesDifficulty(metrics({ barreShare }), 'no_barre')).toBe(expected);
  });

  it.each([
    ['0', 0, true],
    ['exactly at the limit', EASY_CHANGES_MAX_PER_BAR, true],
    ['just above the limit', EASY_CHANGES_MAX_PER_BAR + 1e-9, false],
    ['many per bar', 8, false],
    ['NaN', Number.NaN, false],
  ])('easy_changes with %s changes per bar', (_name, chordChangesPerBar, expected) => {
    expect(matchesDifficulty(metrics({ chordChangesPerBar }), 'easy_changes')).toBe(expected);
  });

  it.each([
    ['both exactly at the limits', STEADY_STRUM_MAX_OFF_BEAT, STEADY_STRUM_MAX_SIXTEENTHS, true],
    ['both zero', 0, 0, true],
    ['off-beat just above', STEADY_STRUM_MAX_OFF_BEAT + 1e-9, 0, false],
    ['sixteenths just above', 0, STEADY_STRUM_MAX_SIXTEENTHS + 1e-9, false],
    ['both above', 1, 1, false],
  ])('steady_strum with %s', (_name, strumOffBeat, strumSixteenths, expected) => {
    expect(matchesDifficulty(metrics({ strumOffBeat, strumSixteenths }), 'steady_strum')).toBe(
      expected
    );
  });

  it.each([
    ['only off-beat measured', { strumOffBeat: 0.1 }],
    ['only sixteenths measured', { strumSixteenths: 0.01 }],
  ])('steady_strum needs both numbers: %s', (_name, over) => {
    expect(matchesDifficulty(metrics(over), 'steady_strum')).toBe(false);
  });

  it('never passes any filter for a song with nothing measured', () => {
    for (const filter of DIFFICULTY_FILTERS) expect(matchesDifficulty(NONE, filter)).toBe(false);
  });

  it('does not let one filter read another filter’s number', () => {
    const onlyBarre = metrics({ barreShare: 0 });
    expect(matchesDifficulty(onlyBarre, 'easy_changes')).toBe(false);
    expect(matchesDifficulty(onlyBarre, 'steady_strum')).toBe(false);
  });
});

describe('suggestedLevel boundaries', () => {
  it('is null when neither barre share nor changes were measured, whatever else is', () => {
    expect(
      suggestedLevel(metrics({ strumOffBeat: 0.9, strumSixteenths: 0.9, chordCount: 20 }))
    ).toBeNull();
  });

  it.each([
    ['only barre share', { barreShare: 0 }],
    ['only changes', { chordChangesPerBar: 0 }],
  ])('gives a level when only %s was measured', (_name, over) => {
    expect(suggestedLevel(metrics(over))).toBe('beginner');
  });

  it.each([
    ['barre at the easy limit counts 0', { barreShare: 0.05 }, 'beginner'],
    [
      'all measured and easy',
      {
        barreShare: 0,
        chordChangesPerBar: 0.7,
        strumOffBeat: 0.5,
        strumSixteenths: 0.15,
        chordCount: 7,
      },
      'beginner',
    ],
    // score 2: barre 0.06 (1) + changes 0.71 (1)
    ['score 2 is still beginner', { barreShare: 0.06, chordChangesPerBar: 0.71 }, 'beginner'],
    // score 3: + 8 chords
    [
      'score 3 is intermediate',
      { barreShare: 0.06, chordChangesPerBar: 0.71, chordCount: 8 },
      'intermediate',
    ],
    // score 4: barre 0.51 (2) + changes 0.71 (1) + 8 chords (1)
    [
      'score 4 is still intermediate',
      { barreShare: 0.51, chordChangesPerBar: 0.71, chordCount: 8 },
      'intermediate',
    ],
    // score 5: barre 0.51 (2) + changes 1.21 (2) + 8 chords (1)
    [
      'score 5 is advanced',
      { barreShare: 0.51, chordChangesPerBar: 1.21, chordCount: 8 },
      'advanced',
    ],
    [
      'the top score 7 is advanced',
      {
        barreShare: 1,
        chordChangesPerBar: 3,
        strumOffBeat: 0.9,
        strumSixteenths: 0.9,
        chordCount: 30,
      },
      'advanced',
    ],
  ] as const)('%s', (_name, over, expected) => {
    expect(suggestedLevel(metrics(over))).toBe(expected);
  });

  it.each([
    [
      'barre exactly at 0.5 is one step, not two',
      { barreShare: 0.5, chordChangesPerBar: 0 },
      'beginner',
    ],
    [
      'barre just above 0.5 is two steps',
      { barreShare: 0.5001, chordChangesPerBar: 0.71, chordCount: 8 },
      'intermediate',
    ],
    [
      'changes exactly at 1.2 are one step',
      { barreShare: 0.5001, chordChangesPerBar: 1.2, chordCount: 8 },
      'intermediate',
    ],
    [
      'changes just above 1.2 are two steps',
      { barreShare: 0.5001, chordChangesPerBar: 1.2001, chordCount: 8 },
      'advanced',
    ],
  ] as const)('%s', (_name, over, expected) => {
    expect(suggestedLevel(metrics(over))).toBe(expected);
  });

  it.each([
    ['0 chords', 0, 'beginner'],
    ['7 chords', 7, 'beginner'],
    ['null chord count', null, 'beginner'],
  ] as const)('does not add a step for %s', (_name, chordCount, expected) => {
    const base = { barreShare: 0.06, chordChangesPerBar: 0.71 };
    expect(suggestedLevel(metrics({ ...base, chordCount }))).toBe(expected);
  });

  it('counts a strum score of 1 for busy-but-not-extreme strumming and 2 beyond the busy limits', () => {
    const base = { barreShare: 0.06, chordChangesPerBar: 0.71 };
    expect(suggestedLevel(metrics({ ...base, strumOffBeat: 0.6, strumSixteenths: 0.2 }))).toBe(
      'intermediate'
    );
    expect(suggestedLevel(metrics({ ...base, strumOffBeat: 0.71, strumSixteenths: 0 }))).toBe(
      'intermediate'
    );
    expect(suggestedLevel(metrics({ ...base, strumOffBeat: 0.7, strumSixteenths: 0.35 }))).toBe(
      'intermediate'
    );
  });

  it('scores strumming as 0 when only one of its two numbers is known', () => {
    const base = { barreShare: 0.06, chordChangesPerBar: 0.71 };
    expect(suggestedLevel(metrics({ ...base, strumOffBeat: 0.99 }))).toBe('beginner');
    expect(suggestedLevel(metrics({ ...base, strumSixteenths: 0.99 }))).toBe('beginner');
  });

  it('treats negative numbers as easy', () => {
    expect(suggestedLevel(metrics({ barreShare: -1, chordChangesPerBar: -1 }))).toBe('beginner');
  });

  it('does not mutate its input and gives the same level for the same input', () => {
    const input = Object.freeze(metrics({ barreShare: 0.3, chordChangesPerBar: 1 }));
    expect(suggestedLevel(input)).toBe(suggestedLevel(input));
  });
});
