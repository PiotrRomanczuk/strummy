/**
 * Skill assessments on the real database: a teacher assesses their own
 * students only, an admin everybody, a student nobody. Changing the status
 * alone keeps the note the teacher wrote (until 2026-08-15 it erased it).
 *
 * @see app/actions/student-skills.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { upsertStudentSkill, type SkillStatus } from './student-skills';

const LONG_AGO = '2026-01-01T00:00:00+00:00';
const SAVED = { success: true };
const NOT_SAVED = { error: 'Could not save the skill' };
const NOT_STAFF = { error: 'Unauthorized. Only teachers and admins can update skills.' };

describeIfRls('upsertStudentSkill', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let demoAdmin: Awaited<ReturnType<typeof createRlsUser>>;
  /** Teaches student A1, as teacher A does; the public demo account is a teacher too. */
  let demoTeacher: Awaited<ReturnType<typeof createRlsUser>>;
  /** Another student of teacher A. */
  let second: Awaited<ReturnType<typeof createRlsUser>>;
  let [skillId, otherSkillId] = ['', ''];

  /** Whoever is signed in assesses student A1. */
  const assess = (status: SkillStatus, note?: string) =>
    upsertStudentSkill(fx.studentA1.id, skillId, status, note);
  const stored = async (studentId = fx.studentA1.id) => {
    const { data, error } = await fx.service
      .from('student_skills')
      .select('skill_id, status, notes, last_assessed_at')
      .eq('student_id', studentId)
      .order('last_assessed_at');
    if (error) throw new Error(`read student_skills failed: ${error.message}`);
    return data;
  };
  /** Student A1 was assessed long ago, with a note. */
  const assessedBefore = async () => {
    const row = { student_id: fx.studentA1.id, skill_id: skillId, status: 'developing' };
    const earlier = { notes: 'Watch the wrist', last_assessed_at: LONG_AGO };
    await seedRow(fx.service, 'student_skills', { ...row, ...earlier });
    return stored();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'skills', { is_development: false });
    demoAdmin = await createRlsUser(fx.service, 'admin', 'skills-demo', { is_development: true });
    demoTeacher = await createRlsUser(fx.service, 'teacher', 'skills-demo', {
      is_development: true,
    });
    second = await createRlsUser(fx.service, 'student', 'skills-second');
    // A lesson starts a collaboration.
    for (const [teacher, student] of [
      [fx.teacherA, second],
      [demoTeacher, fx.studentA1],
    ]) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: teacher.id,
        student_id: student.id,
        scheduled_at: '2031-01-01T10:00:00Z',
      });
    }
    // Student B1 stays a demo account.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // Any two skills of the catalogue. By name, one that another run adds never comes first.
    const { data, error } = await fx.service.from('skills').select('id').order('name').limit(2);
    if (error || !data[1]) throw new Error(`no skills to assess: ${error?.message}`);
    [skillId, otherSkillId] = data.map((skill) => skill.id);
  }, 60_000);

  afterEach(async () => {
    const own = [fx.studentA1.id, second.id];
    const { error } = await fx.service.from('student_skills').delete().in('student_id', own);
    if (error) throw new Error(`student_skills cleanup failed: ${error.message}`);
  });

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin, demoAdmin, demoTeacher, second]);
  });

  it('the own teacher makes the first assessment; the page of the student is refreshed', async () => {
    await actAs(fx.teacherA);
    await upsertStudentSkill(fx.studentA1.id, otherSkillId, 'mastered', 'Another skill');
    const [other] = await stored();
    revalidatedPaths.length = 0;
    const before = Date.now();

    expect(await assess('progressing')).toEqual(SAVED);

    const [untouched, row, ...more] = await stored();
    expect([untouched, more]).toEqual([other, []]);
    expect(row).toMatchObject({ skill_id: skillId, status: 'progressing', notes: null });
    expect(Date.parse(row.last_assessed_at)).toBeGreaterThanOrEqual(before);
    expect(revalidatedPaths).toEqual([`/dashboard/users/${fx.studentA1.id}`]);
  });

  it.each([
    ['no note given: the old one stays', undefined, 'Watch the wrist'],
    ['a new note, trimmed', '  Relax the thumb ', 'Relax the thumb'],
    ['an emptied note is removed', '', null],
    ['a blank note is removed', '  ', null],
  ])('a later assessment changes the same row: %s', async (_what, note, expected) => {
    await assessedBefore();
    await actAs(fx.teacherA);
    expect(await assess('mastered', note)).toEqual(SAVED);

    const [row, ...others] = await stored();
    expect(others).toEqual([]);
    expect(row).toMatchObject({ status: 'mastered', notes: expected });
    expect(Date.parse(row.last_assessed_at)).toBeGreaterThan(Date.parse(LONG_AGO));
  });

  it('two students of one teacher, the same skill: each keeps a row of their own', async () => {
    await actAs(fx.teacherA);
    await upsertStudentSkill(second.id, skillId, 'developing', 'Watch the wrist');
    const theirs = await stored(second.id);
    expect(theirs).toMatchObject([{ status: 'developing', notes: 'Watch the wrist' }]);

    // The first assessment of A1, then a later one.
    for (const status of ['progressing', 'mastered'] as const) {
      expect(await assess(status)).toEqual(SAVED);
      expect(await stored()).toMatchObject([{ skill_id: skillId, status, notes: null }]);
    }
    expect(await stored(second.id)).toEqual(theirs);
  });

  it("another teacher cannot assess the student, and hears nothing of the database's words", async () => {
    await actAs(fx.teacherB);
    expect(await assess('mastered', 'a note')).toEqual(NOT_SAVED);
    expect(await stored()).toEqual([]);
    const before = await assessedBefore();
    expect(await assess('mastered', 'a note')).toEqual(NOT_SAVED);
    expect(await stored()).toEqual(before);
    // The own teacher's same call is saved, so the refusal was about the person.
    await actAs(fx.teacherA);
    expect(await assess('mastered', 'a note')).toEqual(SAVED);
  });

  it('an admin assesses anybody; a student, a demo account and a visitor nobody', async () => {
    await actAs(fx.studentA1);
    expect(await assess('mastered')).toEqual(NOT_STAFF);
    // An admin and the student's own teacher pass the role check and the policies: a demo one is
    // stopped by the guard alone.
    for (const demo of [fx.studentB1, demoAdmin, demoTeacher]) {
      await actAs(demo);
      expect(await assess('mastered')).toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
    }
    actAsAnonymous();
    expect(await assess('mastered')).toEqual(NOT_STAFF);
    expect(await stored()).toEqual([]);

    await actAs(admin);
    expect(await assess('mastered')).toEqual(SAVED);
    expect(await stored()).toMatchObject([{ status: 'mastered' }]);
  });

  it('refuses a note over 1000 characters and an unknown status', async () => {
    await actAs(fx.teacherA);
    const tooLong = await assess('mastered', 'x'.repeat(1001));
    for (const answer of [tooLong, await assess('brilliant' as SkillStatus)]) {
      expect(answer).toEqual({ error: expect.any(String) });
      expect(answer).not.toEqual(NOT_SAVED); // refused before the database
    }
    expect(await stored()).toEqual([]);
    expect(await assess('mastered', 'x'.repeat(1000))).toEqual(SAVED);
  });
});
