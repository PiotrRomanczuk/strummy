/**
 * "Has this teacher had a lesson yet?" on the real database: it decides whether
 * the dashboard greets a new teacher with the first steps.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { hasTeacherAnyLesson } from './teacher-dashboard-any-lesson';

describeIfRls('hasTeacherAnyLesson', () => {
  let fx: TwoTeacherFixture;
  let newcomer: SeededUser;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    newcomer = await createSignedInRlsUser(fx.service, 'teacher', `any-lesson-${Date.now()}`);
  }, 90_000);

  afterAll(async () => {
    if (newcomer) await fx.service.auth.admin.deleteUser(newcomer.userId);
    if (fx) await fx.cleanup();
  });

  const asked = async () => {
    await actAs(newcomer);
    return hasTeacherAnyLesson(newcomer.id);
  };

  it('is no for a new teacher, whatever the others have taught', async () => {
    expect(await asked()).toBe(false);
  });

  it('is no with a student and without a lesson', async () => {
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: newcomer.id,
      student_id: fx.studentA1.id,
      source: 'manual',
    });
    expect(await asked()).toBe(false);
  });

  it('is yes from the first lesson, of any date and status, and no again once it is deleted', async () => {
    const lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: newcomer.id,
      student_id: fx.studentA1.id,
      scheduled_at: '2030-05-06T10:00:00Z',
      status: 'CANCELLED',
    });
    expect(await asked()).toBe(true);

    await updateRow(fx.service, 'lessons', lessonId, { deleted_at: new Date().toISOString() });
    expect(await asked()).toBe(false);
  });

  it('is yes when it cannot be read: nobody with a full book is greeted as new', async () => {
    await actAs(newcomer);
    expect(await hasTeacherAnyLesson('not-an-id')).toBe(true);
  });
});
