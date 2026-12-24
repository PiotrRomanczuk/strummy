/**
 * The admin dashboard's "drifting away" list on the real database. The teacher's
 * name was missing for everyone: the query named a foreign key `teacher_students`
 * no longer has, and the refusal was only logged.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getAdminPlatform } from './admin-platform-queries';

const DAY = 86_400_000;

describeIfRls('getAdminPlatform: students drifting away', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `platform-${Date.now().toString(36)}`);
    // 90 days is the longest gap that still counts, so these two lead the list of five.
    const quietSince = new Date(Date.now() - 90 * DAY - 60_000).toISOString();
    for (const student of [fx.studentA1, fx.studentB1]) {
      await seedRow(fx.service, 'practice_sessions', {
        student_id: student.id,
        duration_minutes: 10,
        created_at: quietSince,
      });
    }
    // Teacher B no longer teaches this student.
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('student_id', fx.studentB1.id);
    if (error) throw new Error(`end collaboration failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('names the current teacher, and nobody once the collaboration ended', async () => {
    const { data: teacher } = await fx.service
      .from('profiles')
      .select('full_name')
      .eq('id', fx.teacherA.id)
      .single();
    expect(teacher?.full_name).toBeTruthy();
    await actAs(admin);

    const { atRisk } = await getAdminPlatform(new Date());

    const row = (student: SeededUser) => atRisk.find(({ id }) => id === student.id);
    expect(row(fx.studentA1)).toMatchObject({ teacher: teacher?.full_name, daysQuiet: 90 });
    expect(row(fx.studentB1)).toMatchObject({ teacher: null, daysQuiet: 90 });
  });
});
