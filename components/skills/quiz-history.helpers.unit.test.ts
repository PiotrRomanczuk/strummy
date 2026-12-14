import {
  cellDate,
  heatLevel,
  isFutureCell,
  MASTERY_LIMIT,
  pickMastery,
  ringTone,
} from './quiz-history.helpers';

const chord = (chordId: string, pct: number, attempts = 5) => ({ chordId, pct, attempts });

describe('quiz-history helpers', () => {
  it('maps answer counts to heat levels', () => {
    expect([0, 1, 4, 5, 9, 10, 19, 20].map(heatLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });

  it('uses 90 / 60 colour thresholds', () => {
    expect([100, 90, 89, 60, 59, 0].map(ringTone)).toEqual([
      'success',
      'success',
      'gold',
      'gold',
      'danger',
      'danger',
    ]);
  });

  it('picks the 12 weakest and the 12 best chords', () => {
    const chords = Array.from({ length: 20 }, (_, i) => chord(`c${i}`, i * 5));
    const weakest = pickMastery(chords, 'weakest');
    const best = pickMastery(chords, 'best');
    expect(weakest).toHaveLength(MASTERY_LIMIT);
    expect(weakest[0].pct).toBe(0);
    expect(weakest[11].pct).toBe(55);
    expect(best[0].pct).toBe(95);
    expect(best[11].pct).toBe(40);
  });

  it('breaks ties by more attempts and does not mutate the input', () => {
    const chords = [chord('a', 50, 2), chord('b', 50, 9)];
    expect(pickMastery(chords, 'weakest').map((c) => c.chordId)).toEqual(['b', 'a']);
    expect(chords[0].chordId).toBe('a');
  });

  it('computes heatmap cell dates (Wed 2026-12-09, Mon..Sun of each week)', () => {
    const now = new Date(2026, 11, 9, 15, 0);
    const mon = cellDate(now, 12, 11, 0);
    expect([mon.getMonth(), mon.getDate()]).toEqual([11, 7]);
    const first = cellDate(now, 12, 0, 0);
    expect([first.getMonth(), first.getDate()]).toEqual([8, 21]);
    expect(isFutureCell(cellDate(now, 12, 11, 2), now)).toBe(false);
    expect(isFutureCell(cellDate(now, 12, 11, 3), now)).toBe(true);
  });
});
