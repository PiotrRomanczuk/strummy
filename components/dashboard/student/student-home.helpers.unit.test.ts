import { countdownParts, greetingKeyFor } from './student-home.helpers';

describe('countdownParts', () => {
  const now = new Date(2026, 11, 6, 18, 0, 0);

  it('splits days, hours and minutes', () => {
    const lesson = new Date(2026, 11, 9, 16, 30, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 2, hours: 22, minutes: 30 });
  });

  it('stays under a day with hours and minutes only', () => {
    const lesson = new Date(2026, 11, 6, 20, 14, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 0, hours: 2, minutes: 14 });
  });

  it('never goes negative once the lesson has started', () => {
    const lesson = new Date(2026, 11, 6, 17, 0, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
});

describe('greetingKeyFor', () => {
  it.each([
    [3, 'greetingStillHere'],
    [9, 'greetingMorning'],
    [14, 'greetingAfternoon'],
    [18, 'greetingEvening'],
    [23, 'greetingLateNight'],
  ])('at %i:00 uses %s', (hour, key) => {
    expect(greetingKeyFor(new Date(2026, 11, 6, hour, 0, 0))).toBe(key);
  });
});
