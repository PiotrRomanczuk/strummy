/**
 * "Did this lesson take place" through the real action, on the real database:
 * the three answers, correcting one, and everything that must change nothing.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import type { AttendanceOutcome } from '@/schemas/LessonAttendanceSchema';

import { confirmLessonAttendance } from './lesson-attendance';

const HOUR = 3_600_000;
const at = (fromNow: number) => new Date(Date.now() + fromNow).toISOString();
const CHANGED = { error: 'The lesson has changed in the meantime' };

describeIfRls('confirmLessonAttendance', () => {
  let fx: TwoTeacherFixture;

  const put = (patch: Record<string, unknown>) =>
    updateRow(fx.service, 'lessons', fx.lessonA.id, patch);
  const stored = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('status, absence_billable')
      .eq('id', fx.lessonA.id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };
  const answer = (outcome: AttendanceOutcome, from?: AttendanceOutcome) =>
    confirmLessonAttendance(fx.lessonA.id, outcome, from);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the action refuses.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // Counting a missed lesson belongs to billing, so the teacher here runs it.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
  }, 60_000);

  afterAll(async () => fx?.cleanup());

  beforeEach(async () => {
    await put({
      status: 'SCHEDULED',
      absence_billable: false,
      deleted_at: null,
      scheduled_at: at(-HOUR),
    });
    await actAs(fx.teacherA);
  });

  it.each([
    ['held', 'COMPLETED', false],
    ['not_held', 'CANCELLED', false],
    ['not_held_billable', 'CANCELLED', true],
  ] as const)(
    'records "%s" for a lesson that waits for an answer',
    async (outcome, status, counted) => {
      await expect(answer(outcome)).resolves.toEqual({ lessonId: fx.lessonA.id });
      expect(await stored()).toEqual({ status, absence_billable: counted });
    }
  );

  describe('a teacher who does not run billing', () => {
    beforeEach(() => updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: false }));
    afterEach(() => updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true }));

    it('cannot count a missed lesson', async () => {
      const refused = { error: 'Only an admin can count a missed lesson' };
      await expect(answer('not_held_billable')).resolves.toEqual(refused);
      expect(await stored()).toEqual({ status: 'SCHEDULED', absence_billable: false });

      await put({ status: 'CANCELLED' });
      await expect(answer('not_held_billable', 'not_held')).resolves.toEqual(refused);
      expect(await stored()).toEqual({ status: 'CANCELLED', absence_billable: false });
    });

    it('answers a lesson, and leaves alone the one the admin counted', async () => {
      await expect(answer('held')).resolves.toEqual({ lessonId: fx.lessonA.id });
      await put({ status: 'CANCELLED', absence_billable: true });
      for (const outcome of ['not_held', 'held'] as const) {
        await expect(answer(outcome, 'not_held_billable')).resolves.toEqual({
          error: 'Only an admin can count a missed lesson',
        });
      }
      expect(await stored()).toEqual({ status: 'CANCELLED', absence_billable: true });
    });
  });

  it.each([
    ['held', 'not_held', 'CANCELLED', false],
    ['held', 'not_held_billable', 'CANCELLED', true],
    ['not_held', 'held', 'COMPLETED', false],
    ['not_held', 'not_held_billable', 'CANCELLED', true],
    ['not_held_billable', 'not_held', 'CANCELLED', false],
    ['not_held_billable', 'held', 'COMPLETED', false],
  ] as const)('corrects "%s" to "%s"', async (from, to, status, counted) => {
    await answer(from);
    await expect(answer(to, from)).resolves.toEqual({ lessonId: fx.lessonA.id });
    expect(await stored()).toEqual({ status, absence_billable: counted });
  });

  it('leaves an answer alone when the page still showed none', async () => {
    await answer('held');
    await expect(answer('not_held')).resolves.toEqual(CHANGED);
    expect(await stored()).toEqual({ status: 'COMPLETED', absence_billable: false });
  });

  it('leaves an answer alone when the page showed another one', async () => {
    await answer('not_held_billable');
    await expect(answer('held', 'not_held')).resolves.toEqual(CHANGED);
    await expect(answer('not_held', 'held')).resolves.toEqual(CHANGED);
    expect(await stored()).toEqual({ status: 'CANCELLED', absence_billable: true });
  });

  it('changes nothing on a lesson moved into the future, answered or not', async () => {
    await put({ scheduled_at: at(HOUR) });
    await expect(answer('not_held')).resolves.toEqual(CHANGED);
    await put({ status: 'COMPLETED' });
    await expect(answer('not_held', 'held')).resolves.toEqual(CHANGED);
    expect((await stored()).status).toBe('COMPLETED');
  });

  it('changes nothing on a deleted lesson', async () => {
    await put({ deleted_at: at(0) });
    await expect(answer('held')).resolves.toEqual(CHANGED);
  });

  it('refuses another teacher, the student and a visitor', async () => {
    await actAs(fx.teacherB);
    await expect(answer('held')).resolves.toEqual(CHANGED);
    await actAs(fx.studentA1);
    await expect(answer('held')).resolves.toEqual({
      error: 'Only teachers and admins can confirm lessons',
    });
    actAsAnonymous();
    await expect(answer('held')).resolves.toEqual({ error: 'Unauthorized' });
    expect((await stored()).status).toBe('SCHEDULED');
  });

  it('refuses once the collaboration has ended, and says so', async () => {
    const link = (ended_at: string | null) =>
      fx.service
        .from('teacher_student_links')
        .update({ ended_at })
        .eq('teacher_id', fx.teacherA.id)
        .eq('student_id', fx.studentA1.id)
        .select('id');
    // The rule is for a teacher; an admin may still change the lesson.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: false });
    // Not before its start, which the fixture has just set.
    expect((await link(at(60_000))).data).toHaveLength(1);
    try {
      await expect(answer('held')).resolves.toEqual({
        error: 'The collaboration with this student has ended',
        hasCollaborationEnded: true,
      });
      expect((await stored()).status).toBe('SCHEDULED');
    } finally {
      expect((await link(null)).data).toHaveLength(1);
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
    }
  });

  it('refuses a demo account and a malformed request', async () => {
    await expect(confirmLessonAttendance('not-a-uuid', 'held')).resolves.toEqual({
      error: 'Invalid request',
    });
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: true });
    try {
      await expect(answer('held')).resolves.toEqual({ error: expect.any(String) });
      expect((await stored()).status).toBe('SCHEDULED');
    } finally {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    }
  });
});
