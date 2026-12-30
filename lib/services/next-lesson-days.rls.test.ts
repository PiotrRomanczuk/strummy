/**
 * The due date the homework form suggests, read under real sessions: only the
 * teacher's own lessons, only scheduled ones that are still ahead.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getNextLessonDays } from './next-lesson-days';

/** Noon UTC, so the day is the same in Poland all year round. */
const inDays = (days: number) => {
  const day = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  return { day, at: `${day}T12:00:00Z` };
};

describeIfRls('getNextLessonDays on the real database', () => {
  let fx: TwoTeacherFixture;
  let first: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const pair = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
    const lesson = (days: number, more: object = {}) =>
      seedRow(fx.service, 'lessons', {
        ...pair,
        title: 'RLS next lesson',
        scheduled_at: inDays(days).at,
        status: 'SCHEDULED',
        ...more,
      });
    await lesson(2, { status: 'CANCELLED' });
    await lesson(3, { deleted_at: new Date().toISOString() });
    first = await lesson(5);
    await lesson(12);
  }, 60_000);

  afterAll(() => fx?.cleanup());

  it('skips cancelled and deleted lessons', async () => {
    await actAs(fx.teacherA);
    expect((await getNextLessonDays())[fx.studentA1.id]).toBe(inDays(5).day);
  });

  it('counts from the lesson the form was opened from', async () => {
    await actAs(fx.teacherA);
    expect((await getNextLessonDays(first))[fx.studentA1.id]).toBe(inDays(12).day);
  });

  it("gives another teacher nothing about teacher A's student", async () => {
    await actAs(fx.teacherB);
    expect(await getNextLessonDays()).not.toHaveProperty(fx.studentA1.id);
  });

  it('gives an anonymous visitor nothing', async () => {
    await actAsAnonymous();
    expect(await getNextLessonDays()).toEqual({});
  });
});
