import { nextSlotLocal } from './lesson-form.helpers';

describe('nextSlotLocal (#3744)', () => {
  // Tuesday 15 December 2026, 10:00 local time.
  const now = new Date(2026, 11, 15, 10, 0);

  it('returns the next matching weekday at the slot time', () => {
    expect(nextSlotLocal({ day: 3, time: '17:30' }, now)).toBe('2026-12-16T17:30');
  });

  it('uses today when the slot is still ahead, next week when it has passed', () => {
    expect(nextSlotLocal({ day: 2, time: '16:00' }, now)).toBe('2026-12-15T16:00');
    expect(nextSlotLocal({ day: 2, time: '09:00' }, now)).toBe('2026-12-22T09:00');
  });

  it('is empty without a day or a time', () => {
    expect(nextSlotLocal({ day: null, time: '17:00' }, now)).toBe('');
    expect(nextSlotLocal({ day: 3, time: null }, now)).toBe('');
    expect(nextSlotLocal(undefined, now)).toBe('');
  });
});
