/**
 * The skill catalogue and a student's assessments, read from the real
 * database. Who reads whose assessments: student-detail-queries.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { getSkills, getStudentSkills } from './student-skills-queries';

describeIfRls('skill reads', () => {
  let fx: TwoTeacherFixture;
  /** Another student of teacher A. */
  let second: Awaited<ReturnType<typeof createRlsUser>>;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    second = await createRlsUser(fx.service, 'student', 'skills-second');
    await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: second.id,
      scheduled_at: '2031-01-01T10:00:00Z',
    });
    await actAs(fx.teacherA);
  }, 60_000);

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [second]);
  });

  it("the chosen student's assessments, each with its skill from the catalogue", async () => {
    // By name, a skill that another test run adds never comes first.
    const [skill] = (await getSkills()).sort((a, b) => a.name.localeCompare(b.name));
    const row = { student_id: fx.studentA1.id, skill_id: skill.id, status: 'developing' };
    const id = await seedRow(fx.service, 'student_skills', { ...row, notes: 'Watch the wrist' });
    const ofSecond = { ...row, student_id: second.id };
    await seedRow(fx.service, 'student_skills', ofSecond);

    expect(await getStudentSkills(fx.studentA1.id)).toEqual([
      expect.objectContaining({ ...row, id, notes: 'Watch the wrist', skill }),
    ]);
    expect(await getStudentSkills(second.id)).toEqual([expect.objectContaining(ofSecond)]);
  });

  it('a read that fails throws instead of answering an empty list', async () => {
    const timedOut = { code: '57014', message: 'canceling statement' };
    const database = jest.spyOn(globalThis, 'fetch');
    database.mockImplementation(async () => Response.json(timedOut, { status: 500 }));
    try {
      await expect(getSkills()).rejects.toThrow('Could not load the skills');
      await expect(getStudentSkills(fx.studentA1.id)).rejects.toThrow('Could not load the skills');
    } finally {
      database.mockRestore();
    }
  });
});
