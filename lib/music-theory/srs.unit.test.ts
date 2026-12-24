import { computeNextSRSState, DEFAULT_EASE, newSRSCard, type SRSCard } from './srs';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-24T18:00:00Z');

/** Repeatable randomness (mulberry32), so a failing history can be replayed by its seed. */
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The card after a run of answers: "R" right, "W" wrong. */
const after = (answers: string, card: SRSCard = newSRSCard(NOW)): SRSCard =>
  [...answers].reduce((current, a) => computeNextSRSState(current, a === 'R', NOW), card);

const daysAhead = (iso: string, now = NOW) => (Date.parse(iso) - now) / DAY;

describe('newSRSCard', () => {
  it('is due at once, with no review counted', () => {
    const iso = new Date(NOW).toISOString();
    expect(newSRSCard(NOW)).toEqual({
      repetitions: 0,
      interval_days: 1,
      ease_factor: DEFAULT_EASE,
      next_review_at: iso,
      last_reviewed_at: iso,
    });
  });
});

describe('computeNextSRSState: the ladder of intervals', () => {
  it.each([
    ['first right answer', 'R', 1, 1],
    ['second', 'RR', 2, 6],
    ['third: 6 × 2.5', 'RRR', 3, 15],
    ['fourth: 15 × 2.5 rounded', 'RRRR', 4, 38],
    ['first wrong answer', 'W', 0, 1],
    ['a lapse after a long run', 'RRRRRW', 0, 1],
    ['right after a lapse starts over at one day', 'RRRRRWR', 1, 1],
    ['then six days', 'RRRRRWRR', 2, 6],
    ['then 6 × 2.3, slower than before the lapse', 'RRRRRWRRR', 3, 14],
  ])('%s', (_name, answers, repetitions, interval) => {
    expect(after(answers)).toMatchObject({ repetitions, interval_days: interval });
  });

  it.each([
    [1, 2.3],
    [3, 1.9],
    [5, 1.5],
    [6, 1.3],
    [7, 1.3],
    [40, 1.3],
  ])('%i wrong answers bring the ease down to %f, never lower', (wrong, ease) => {
    expect(after('W'.repeat(wrong)).ease_factor).toBeCloseTo(ease, 10);
  });

  it('a right answer never changes the ease', () => {
    expect(after('WWRRRR').ease_factor).toBeCloseTo(2.1, 10);
  });
});

describe('computeNextSRSState: when the next review falls', () => {
  it.each([
    ['late, a month after it was due', NOW + 30 * DAY],
    ['early, the same minute', NOW + 60_000],
    ['with a clock that went back a year', NOW - 365 * DAY],
  ])('counts from the answer, not from the due date: %s', (_name, now) => {
    const next = computeNextSRSState(after('RR'), true, now);
    expect(next.last_reviewed_at).toBe(new Date(now).toISOString());
    expect(next.interval_days).toBe(15);
    // An hour of slack: the server runs on Warsaw time, where a day can have 23 or 25 hours.
    expect(Math.abs(daysAhead(next.next_review_at, now) - 15)).toBeLessThanOrEqual(1 / 24);
  });

  it.each([
    ['the end of a year', '2026-12-31T12:00:00Z', '2027-01-01'],
    ['the end of February', '2027-02-28T12:00:00Z', '2027-03-01'],
    ['a leap day', '2028-02-28T12:00:00Z', '2028-02-29'],
    ['the night the clocks go forward', '2027-03-27T12:00:00Z', '2027-03-28'],
    ['the night the clocks go back', '2026-10-24T12:00:00Z', '2026-10-25'],
  ])('one day later across %s', (_name, now, day) => {
    const next = computeNextSRSState(newSRSCard(0), false, Date.parse(now));
    expect(next.next_review_at.slice(0, 10)).toBe(day);
  });
});

describe('computeNextSRSState: any history of answers', () => {
  const histories = Array.from({ length: 200 }, (_, seed) => {
    const rng = seededRng(seed);
    const chanceOfRight = rng();
    return Array.from({ length: 60 }, () => rng() < chanceOfRight);
  });

  it('keeps every promise of the schedule after every answer', () => {
    for (const [seed, history] of histories.entries()) {
      let card: SRSCard = newSRSCard(NOW);
      for (const [step, isRight] of history.entries()) {
        const before = { ...card };
        const next = computeNextSRSState(card, isRight, NOW);
        const at = `history ${seed}, answer ${step + 1}`;

        expect([at, card]).toEqual([at, before]);
        expect([at, Number.isInteger(next.interval_days)]).toEqual([at, true]);
        expect([at, next.interval_days >= 1]).toEqual([at, true]);
        expect([at, Date.parse(next.next_review_at) > NOW]).toEqual([at, true]);
        expect([at, next.ease_factor >= 1.3 && next.ease_factor <= DEFAULT_EASE]).toEqual([
          at,
          true,
        ]);
        expect([at, next.repetitions]).toEqual([at, isRight ? card.repetitions + 1 : 0]);
        // Knowing a chord never brings its next review closer.
        if (isRight) {
          expect([at, next.interval_days >= card.interval_days]).toEqual([at, true]);
        } else {
          expect([at, next.interval_days]).toEqual([at, 1]);
        }
        card = next;
      }
    }
  });

  // The 17th right answer in a row used to land in the year 17568, a date the
  // database refuses; the 21st did not fit a JavaScript date and threw.
  it.each([1.3, 1.9, 2.5])('never schedules past 100 years (ease %f)', (ease) => {
    let card: SRSCard = { ...newSRSCard(NOW), ease_factor: ease };
    for (let answer = 1; answer <= 200; answer++) {
      const next = computeNextSRSState(card, true, NOW);
      expect(next.interval_days).toBeLessThanOrEqual(36_500);
      expect(next.next_review_at).toMatch(/^2\d{3}-/);
      card = next;
    }
    expect(card).toMatchObject({ repetitions: 200, interval_days: 36_500 });
  });

  it.each([2_270_520, 88_692_188, 3.4e38])(
    'brings an interval of %f days saved before the limit back under it',
    (stored) => {
      const next = computeNextSRSState(
        { repetitions: 16, interval_days: stored, ease_factor: 2.5 },
        true,
        NOW
      );
      expect(next.interval_days).toBe(36_500);
    }
  );
});
