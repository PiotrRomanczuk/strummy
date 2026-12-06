import {
  isPracticeTempo,
  PRACTICE_TEMPO_MAX,
  PRACTICE_TEMPO_MIN,
  PracticeTempoPercentSchema,
} from '../PracticeTempoSchema';
import { SongPartTempoInputSchema } from '../SongPartProgressSchema';

const STUDENT = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';
const SONG = '8d9e0f1a-2b3c-4d5e-8f6a-7b8c9d0e1f2a';

describe('PracticeTempoPercentSchema', () => {
  it('is 40–100 whole percent, the range the song card can play', () => {
    expect([PRACTICE_TEMPO_MIN, PRACTICE_TEMPO_MAX]).toEqual([40, 100]);
    for (const tempo of [40, 41, 75, 99, 100]) expect(isPracticeTempo(tempo)).toBe(true);
  });

  it.each([39, 0, -50, 101, 150, 200, 75.5, Number.NaN, Infinity])('refuses %s', (tempo) => {
    expect(isPracticeTempo(tempo)).toBe(false);
    expect(PracticeTempoPercentSchema.safeParse(tempo).success).toBe(false);
  });

  it('refuses numbers written as text', () => {
    expect(PracticeTempoPercentSchema.safeParse('80').success).toBe(false);
  });
});

describe('SongPartTempoInputSchema', () => {
  const valid = { studentId: STUDENT, songId: SONG, partLabel: 'A', tempoPercent: 80 };

  it('accepts a part mark, a whole-song mark (null label) and an optional lesson', () => {
    expect(SongPartTempoInputSchema.safeParse(valid).success).toBe(true);
    expect(SongPartTempoInputSchema.safeParse({ ...valid, partLabel: null }).success).toBe(true);
    expect(SongPartTempoInputSchema.safeParse({ ...valid, lessonId: SONG }).success).toBe(true);
  });

  it('refuses a missing label (undefined is not "the whole song")', () => {
    const { partLabel: _omitted, ...withoutLabel } = valid;
    expect(SongPartTempoInputSchema.safeParse(withoutLabel).success).toBe(false);
  });

  it.each([
    ['empty label', { partLabel: '' }],
    ['17-character label', { partLabel: 'x'.repeat(17) }],
    ['tempo below the card range', { tempoPercent: 39 }],
    ['tempo above full speed', { tempoPercent: 101 }],
    ['fractional tempo', { tempoPercent: 80.5 }],
    ['student id that is not a uuid', { studentId: 'me' }],
    ['song id that is not a uuid', { songId: '123' }],
    ['lesson id that is not a uuid', { lessonId: 'lesson' }],
  ])('refuses %s', (_name, patch) => {
    expect(SongPartTempoInputSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });

  it('accepts a 16-character label (the column limit)', () => {
    const parsed = SongPartTempoInputSchema.safeParse({ ...valid, partLabel: 'x'.repeat(16) });
    expect(parsed.success).toBe(true);
  });

  it('drops fields it does not know, so a caller cannot smuggle marked_by in', () => {
    const parsed = SongPartTempoInputSchema.parse({ ...valid, marked_by: 'someone-else' });
    expect(parsed).not.toHaveProperty('marked_by');
  });
});
