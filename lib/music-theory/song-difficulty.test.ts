import {
  isDifficultyFilter,
  matchesDifficulty,
  suggestedLevel,
  type SongDifficultyMetrics,
} from './song-difficulty';

const metrics = (over: Partial<SongDifficultyMetrics> = {}): SongDifficultyMetrics => ({
  barreShare: 0,
  chordChangesPerBar: 0.5,
  strumOffBeat: 0.4,
  strumSixteenths: 0.05,
  chordCount: 4,
  ...over,
});

describe('isDifficultyFilter', () => {
  it('accepts the three filters and nothing else', () => {
    expect(isDifficultyFilter('no_barre')).toBe(true);
    expect(isDifficultyFilter('easy_changes')).toBe(true);
    expect(isDifficultyFilter('steady_strum')).toBe(true);
    expect(isDifficultyFilter('hard')).toBe(false);
    expect(isDifficultyFilter('')).toBe(false);
  });
});

describe('matchesDifficulty', () => {
  it('no_barre keeps songs at or below 5% barre chords', () => {
    expect(matchesDifficulty(metrics({ barreShare: 0.05 }), 'no_barre')).toBe(true);
    expect(matchesDifficulty(metrics({ barreShare: 0.06 }), 'no_barre')).toBe(false);
  });

  it('easy_changes keeps songs at or below 0.7 changes per bar', () => {
    expect(matchesDifficulty(metrics({ chordChangesPerBar: 0.7 }), 'easy_changes')).toBe(true);
    expect(matchesDifficulty(metrics({ chordChangesPerBar: 0.71 }), 'easy_changes')).toBe(false);
  });

  it('steady_strum needs both a low off-beat share and few sixteenths', () => {
    expect(
      matchesDifficulty(metrics({ strumOffBeat: 0.5, strumSixteenths: 0.15 }), 'steady_strum')
    ).toBe(true);
    expect(matchesDifficulty(metrics({ strumOffBeat: 0.51 }), 'steady_strum')).toBe(false);
    expect(matchesDifficulty(metrics({ strumSixteenths: 0.16 }), 'steady_strum')).toBe(false);
  });

  it('leaves out a song whose value was not measured', () => {
    expect(matchesDifficulty(metrics({ barreShare: null }), 'no_barre')).toBe(false);
    expect(matchesDifficulty(metrics({ chordChangesPerBar: null }), 'easy_changes')).toBe(false);
    expect(matchesDifficulty(metrics({ strumOffBeat: null }), 'steady_strum')).toBe(false);
    expect(matchesDifficulty(metrics({ strumSixteenths: null }), 'steady_strum')).toBe(false);
  });
});

describe('suggestedLevel', () => {
  it('calls an open-chord, slow-change, steady song beginner', () => {
    expect(suggestedLevel(metrics())).toBe('beginner');
  });

  it('calls a song with some barre chords and regular changes intermediate', () => {
    expect(
      suggestedLevel(metrics({ barreShare: 0.3, chordChangesPerBar: 0.9, strumOffBeat: 0.6 }))
    ).toBe('intermediate');
  });

  it('calls a barre-heavy, fast-changing, busy song advanced', () => {
    expect(
      suggestedLevel(
        metrics({
          barreShare: 0.8,
          chordChangesPerBar: 1.5,
          strumOffBeat: 0.75,
          strumSixteenths: 0.4,
          chordCount: 9,
        })
      )
    ).toBe('advanced');
  });

  it('scores the strumming as zero when it was not measured', () => {
    const base = metrics({ barreShare: 0.8, chordChangesPerBar: 1.5 });
    expect(suggestedLevel({ ...base, strumOffBeat: null, strumSixteenths: null })).toBe(
      'intermediate'
    );
  });

  it('counts many chords once', () => {
    const fourPoints = metrics({ barreShare: 0.8, chordChangesPerBar: 1.5 });
    expect(suggestedLevel(fourPoints)).toBe('intermediate');
    expect(suggestedLevel({ ...fourPoints, chordCount: 8 })).toBe('advanced');
  });

  it('suggests nothing when neither barre chords nor changes were measured', () => {
    expect(suggestedLevel(metrics({ barreShare: null, chordChangesPerBar: null }))).toBeNull();
  });
});
