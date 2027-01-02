/**
 * The form's day and hour and the database's one moment, both ways. Expected
 * moments are built from local parts, as the helpers do, so the zone of the
 * machine does not matter. Songs of a lesson: lesson-songs.unit.test.ts.
 */
import { prepareLessonForDb, transformLessonData } from './utils';

const PEOPLE = {
  student_id: '00000000-0000-4000-a000-000000000001',
  teacher_id: '00000000-0000-4000-a000-000000000002',
};
/** 1 March 2026 at the given hour, as the database stores it. */
const march1 = (hour: number, minute = 0) => new Date(2026, 2, 1, hour, minute).toISOString();

describe('prepareLessonForDb', () => {
  it('turns the day and the hour into scheduled_at, over the one that was sent', () => {
    const sent = { ...PEOPLE, scheduled_at: march1(8), date: '2026-03-01', start_time: '15:30' };
    expect(prepareLessonForDb(sent)).toStrictEqual({ ...PEOPLE, scheduled_at: march1(15, 30) });
  });

  it('takes midnight for a day without an hour', () => {
    expect(prepareLessonForDb({ date: '2026-03-01' })).toStrictEqual({ scheduled_at: march1(0) });
  });

  it('keeps scheduled_at as sent when there is no day', () => {
    const sent = { scheduled_at: '2026-03-01T15:00:00.000Z' };
    expect(prepareLessonForDb(sent)).toStrictEqual(sent);
  });

  it('leaves out what is undefined, what has no column and what the database numbers itself', () => {
    const sent = {
      ...PEOPLE,
      title: undefined,
      notes: null,
      song_ids: ['00000000-0000-4000-a000-000000000009'],
      time: '15:00',
      creator_user_id: PEOPLE.teacher_id,
      lesson_number: 3,
      lesson_teacher_number: 3,
    };
    expect(prepareLessonForDb(sent)).toStrictEqual({ ...PEOPLE, notes: null });
  });
});

describe('transformLessonData', () => {
  const lesson = { ...PEOPLE, status: 'SCHEDULED' as const, scheduled_at: march1(9, 5) };

  it('adds the day and the hour of scheduled_at, with leading zeros', () => {
    expect(transformLessonData(lesson)).toEqual({
      ...lesson,
      date: '2026-03-01',
      start_time: '09:05',
    });
  });

  it.each([
    ['day', { date: '2026-03-01' }],
    ['hour', { start_time: '09:05' }],
  ])('completes a lesson that has only the %s', (_which, half) => {
    expect(transformLessonData({ ...lesson, ...half })).toEqual({
      ...lesson,
      date: '2026-03-01',
      start_time: '09:05',
    });
  });

  it('keeps a day and an hour that are already there', () => {
    const filled = { ...lesson, date: '2026-04-15', start_time: '10:30' };
    expect(transformLessonData(filled)).toEqual(filled);
  });
});
