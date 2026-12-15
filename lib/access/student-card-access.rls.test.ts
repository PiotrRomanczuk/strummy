/**
 * The student card page's guard (`/dashboard/users/[id]`, OpenProject #2835),
 * asked with each viewer's own signed-in client on the dev stack: admin any
 * card; a teacher only a student they teach now; a student opening their own
 * card is sent to `/dashboard`; every other case looks like a missing card.
 *
 * @see lib/access/student-card-access.ts
 */
import {
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { canReadStudent, studentCardAccess } from './student-card-access';

describeIfRls('studentCardAccess — who sees which student card', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const viewer = (user: SeededUser, role: 'admin' | 'teacher' | 'student') => ({
    profileId: user.id,
    isAdmin: role === 'admin',
    isTeacher: role === 'teacher',
  });
  const access = (user: SeededUser, role: 'admin' | 'teacher' | 'student', studentId: string) =>
    studentCardAccess(user.client, viewer(user, role), studentId);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `card-guard-${Date.now()}`);
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('an admin sees every card', async () => {
    expect(await access(admin, 'admin', fx.studentA1.id)).toBe('show');
    expect(await access(admin, 'admin', fx.studentB1.id)).toBe('show');
  });

  it("a teacher sees their own student's card and not the other teacher's", async () => {
    expect(await access(fx.teacherA, 'teacher', fx.studentA1.id)).toBe('show');
    expect(await access(fx.teacherA, 'teacher', fx.studentB1.id)).toBe('not-found');
    expect(await access(fx.teacherB, 'teacher', fx.studentA1.id)).toBe('not-found');
  });

  it('a student is sent away from their own card and finds no other', async () => {
    expect(await access(fx.studentA1, 'student', fx.studentA1.id)).toBe('redirect');
    expect(await access(fx.studentA1, 'student', fx.studentB1.id)).toBe('not-found');
  });

  it('a viewer without a profile sees nothing', async () => {
    const nobody = { profileId: null, isAdmin: false, isTeacher: false };
    expect(await studentCardAccess(fx.service, nobody, fx.studentA1.id)).toBe('not-found');
    expect(await canReadStudent(fx.service, nobody, fx.studentA1.id)).toBe(false);
  });

  it('after the collaboration ends, the teacher no longer sees the card', async () => {
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherB.id)
      .eq('student_id', fx.studentB1.id)
      .is('ended_at', null);
    expect(error).toBeNull();
    expect(await access(fx.teacherB, 'teacher', fx.studentB1.id)).toBe('not-found');
  });
});
