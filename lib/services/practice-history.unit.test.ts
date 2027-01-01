import { isLoggedToday } from './practice-history';

/**
 * The studio's day starts at 23:00 UTC in winter and at 22:00 UTC in summer.
 * The runner's own zone (UTC in CI) must not matter.
 */
describe('isLoggedToday', () => {
  it.each([
    ['winter: 00:00 → 23:59 of the same day', '2026-12-23T23:00:00Z', '2026-12-24T22:59:59Z', true],
    ['winter: 23:59 → 00:00 of the next', '2026-12-23T22:59:59Z', '2026-12-23T23:00:00Z', false],
    ['summer: 00:00 → 23:59 of the same day', '2026-07-23T22:00:00Z', '2026-07-24T21:59:59Z', true],
    ['summer: 23:59 → 00:00 of the next', '2026-07-23T21:59:59Z', '2026-07-23T22:00:00Z', false],
    [
      'the day the clocks go back has 25 hours',
      '2026-10-24T22:00:00Z',
      '2026-10-25T22:59:59Z',
      true,
    ],
    [
      'the same date a year ago is not today',
      '2025-12-24T12:00:00Z',
      '2026-12-24T12:00:00Z',
      false,
    ],
  ])('%s', (_name, createdAt, now, isToday) => {
    expect(isLoggedToday(createdAt, new Date(now))).toBe(isToday);
  });
});
