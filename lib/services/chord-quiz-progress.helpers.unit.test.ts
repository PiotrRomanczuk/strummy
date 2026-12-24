import {
  bestStreak,
  heartsLeft,
  heatmapWeeks,
  levelFor,
  quizStreak,
  totalOfLastDays,
  warsawDay,
  xpFor,
  type QuizDay,
} from './chord-quiz-progress.helpers';

const played = (day: string, answers = 10): QuizDay => ({
  day,
  answers,
  correct: answers - 1,
  rounds: 1,
});

describe('chord quiz progress helpers', () => {
  it('turns correct answers into XP and levels', () => {
    expect(xpFor(12)).toBe(120);
    expect(levelFor(0)).toEqual({ level: 1, toNext: 250 });
    expect(levelFor(249)).toEqual({ level: 1, toNext: 1 });
    expect(levelFor(250)).toEqual({ level: 2, toNext: 250 });
    expect(levelFor(260)).toEqual({ level: 2, toNext: 240 });
  });

  it('counts hearts down and never below zero', () => {
    expect(heartsLeft(0)).toBe(5);
    expect(heartsLeft(2)).toBe(3);
    expect(heartsLeft(9)).toBe(0);
  });
});

describe('warsawDay', () => {
  it.each([
    ['a minute to midnight in winter', '2026-12-10T22:59:00Z', '2026-12-10'],
    ['midnight in winter', '2026-12-10T23:00:00Z', '2026-12-11'],
    ['a minute to midnight in summer', '2026-07-01T21:59:00Z', '2026-07-01'],
    ['midnight in summer', '2026-07-01T22:00:00Z', '2026-07-02'],
    ['New Year in Warsaw, still December in UTC', '2026-12-31T23:30:00Z', '2027-01-01'],
    ['a leap day', '2028-02-28T23:30:00Z', '2028-02-29'],
  ])('%s', (_name, moment, day) => {
    expect(warsawDay(new Date(moment))).toBe(day);
  });
});

describe('quizStreak', () => {
  it.each([
    ['today and two days before', ['2026-10-10', '2026-10-09', '2026-10-08'], '2026-10-10', 3],
    ['nothing yet today: alive until midnight', ['2026-10-09', '2026-10-08'], '2026-10-10', 2],
    ['a day missed', ['2026-10-08', '2026-10-07'], '2026-10-10', 0],
    ['a gap ends it', ['2026-10-10', '2026-10-08'], '2026-10-10', 1],
    ['never played', [], '2026-10-10', 0],
    ['any order, a day named twice', ['2026-10-09', '2026-10-10', '2026-10-09'], '2026-10-10', 2],
    ['over New Year', ['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01', 3],
    ['over a leap day', ['2028-03-01', '2028-02-29', '2028-02-28'], '2028-03-01', 3],
    // Going back 24 hours at a time used to skip or repeat these Sundays.
    ['the spring clock change', ['2027-03-28', '2027-03-27'], '2027-03-29', 2],
    ['only the 23-hour Sunday', ['2027-03-28'], '2027-03-29', 1],
    ['the autumn clock change', ['2026-10-26', '2026-10-25', '2026-10-24'], '2026-10-26', 3],
  ])('%s', (_name, days, today, streak) => {
    expect(quizStreak(days, today)).toBe(streak);
  });
});

describe('bestStreak', () => {
  it.each([
    ['nothing', [], 0],
    ['one day', ['2026-10-01'], 1],
    ['the longest of two runs', ['2026-10-09', '2026-10-03', '2026-10-02', '2026-10-01'], 3],
    ['a single missed day ends a run', ['2026-10-05', '2026-10-04', '2026-10-02', '2026-10-01'], 2],
    ['over a clock change', ['2026-10-26', '2026-10-25', '2026-10-24'], 3],
    ['a day named twice counts once', ['2026-10-02', '2026-10-02', '2026-10-01'], 2],
  ])('%s', (_name, days, best) => {
    expect(bestStreak(days)).toBe(best);
  });
});

describe('heatmapWeeks', () => {
  /** [week, weekday] of the only filled cell. */
  const cellOf = (day: string, today: string): [number, number] | null => {
    const weeks = heatmapWeeks([played(day)], today, 12);
    expect(weeks.map((week) => week.length)).toEqual(Array(12).fill(7));
    const week = weeks.findIndex((w) => w.some((n) => n > 0));
    return week === -1 ? null : [week, weeks[week].findIndex((n) => n > 0)];
  };

  it.each([
    ['today, a Wednesday', '2026-12-09', '2026-12-09', [11, 2]],
    ['Monday of this week', '2026-12-07', '2026-12-09', [11, 0]],
    ['Sunday of last week', '2026-12-06', '2026-12-09', [10, 6]],
    ['the first cell', '2026-09-21', '2026-12-09', [0, 0]],
    ['the day before the first cell', '2026-09-20', '2026-12-09', null],
    ['today, a Monday', '2026-12-07', '2026-12-07', [11, 0]],
    ['today, a Sunday', '2026-12-13', '2026-12-13', [11, 6]],
    ['the Sunday the clocks go back', '2026-10-25', '2026-12-09', [4, 6]],
    ['the Monday after it', '2026-10-26', '2026-12-09', [5, 0]],
  ])('%s', (_name, day, today, cell) => {
    expect(cellOf(day, today)).toEqual(cell);
  });
});

describe('totalOfLastDays', () => {
  it('counts 30 days with today, and not the 31st', () => {
    const days = [played('2026-12-24'), played('2026-11-25', 5), played('2026-11-24', 100)];
    expect(totalOfLastDays(days, '2026-12-24', 30)).toEqual({
      answers: 15,
      correct: 13,
      rounds: 2,
    });
  });

  it('is zero without any day', () => {
    expect(totalOfLastDays([], '2026-12-24', 30)).toEqual({ answers: 0, correct: 0, rounds: 0 });
  });
});
