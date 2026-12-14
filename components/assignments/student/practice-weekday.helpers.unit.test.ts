import { practiceDayWeekdays } from './practice-weekday.helpers';

describe('practiceDayWeekdays', () => {
  it('ends on today and counts back, 0 = Sunday', () => {
    // Wednesday 2026-12-09
    expect(practiceDayWeekdays(7, new Date(2026, 11, 9))).toEqual([4, 5, 6, 0, 1, 2, 3]);
  });
});
