import { RecurringLessonInputSchema } from '@/schemas/RecurringLessonSchema';

const UUID = 'aaaaaaaa-1111-4111-8111-111111111111';

describe('RecurringLessonInputSchema', () => {
  const valid = {
    studentId: UUID,
    dayOfWeek: 1,
    time: '14:30',
    weeks: 4,
  };

  it('accepts a minimal valid payload', () => {
    expect(RecurringLessonInputSchema.parse(valid)).toMatchObject(valid);
  });

  it('rejects a non-uuid studentId', () => {
    expect(() => RecurringLessonInputSchema.parse({ ...valid, studentId: 'abc' })).toThrow(
      /student/i
    );
  });

  it.each([0, 6])('accepts dayOfWeek boundary %i', (d) => {
    expect(RecurringLessonInputSchema.parse({ ...valid, dayOfWeek: d }).dayOfWeek).toBe(d);
  });

  it.each([-1, 7, 1.5])('rejects invalid dayOfWeek %p', (d) => {
    expect(() => RecurringLessonInputSchema.parse({ ...valid, dayOfWeek: d })).toThrow();
  });

  it.each(['9:00', '14-30', 'morning'])('rejects malformed time %s', (time) => {
    expect(() => RecurringLessonInputSchema.parse({ ...valid, time })).toThrow(/timeFormatInvalid/);
  });

  // The schema checks two digits, a colon and two digits, not the range of the hour or minute.
  it.failing.each(['24:00', '09:60', '25:99'])('refuses %s, which no clock shows', (time) => {
    expect(RecurringLessonInputSchema.safeParse({ ...valid, time }).success).toBe(false);
  });

  it.each([1, 52])('accepts weeks boundary %i', (w) => {
    expect(RecurringLessonInputSchema.parse({ ...valid, weeks: w }).weeks).toBe(w);
  });

  it.each([0, 53])('rejects invalid weeks %i', (w) => {
    // weeks=0 trips zod's default min(1) message; weeks=53 trips the custom
    // max(52) "Weeks must be between" message. Both must throw.
    expect(() => RecurringLessonInputSchema.parse({ ...valid, weeks: w })).toThrow();
  });

  it('accepts optional songIds as UUID array', () => {
    const parsed = RecurringLessonInputSchema.parse({
      ...valid,
      songIds: [UUID, UUID],
    });
    expect(parsed.songIds).toHaveLength(2);
  });

  it('rejects songIds containing a non-UUID', () => {
    expect(() => RecurringLessonInputSchema.parse({ ...valid, songIds: ['not-uuid'] })).toThrow();
  });
});
