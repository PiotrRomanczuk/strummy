/**
 * A student without an active teacher–student link is assigned to a teacher by
 * an admin (migration 20261223160000, owner decision 2026-12-23). A teacher's
 * lesson neither starts nor reopens a collaboration.
 *
 * Fixture: seedTwoTeachers (A teaches A1, B teaches B1) plus students made for
 * this file: `untaught` (no link ever), `formerA` (A's collaboration ended),
 * `formerB` (B's collaboration ended, with an old lesson of B's) and one fresh
 * student per admin case. Each test writes only rows it records for cleanup.
 */
import {
  RLS_EMAIL_DOMAIN,
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

type Student = Omit<SeededUser, 'client'>;

describeIfRls('a student without an active link is assigned by an admin', () => {
  let fx: TwoTeacherFixture;
  const users: Student[] = [];
  const lessonIds: string[] = [];
  const shadowIds: string[] = [];
  const tag = `unl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let untaught: Student;
  let formerA: Student;
  let formerB: Student;
  let oldLessonB = '';

  const newStudent = async (label: string) => {
    const user = await createRlsUser(fx.service, 'student', `${label}-${tag}`);
    users.push(user);
    return user;
  };
  const lessonFor = (teacherId: string, studentId: string) => ({
    teacher_id: teacherId,
    student_id: studentId,
    title: `RLS unlinked ${tag}`,
    scheduled_at: '2030-07-01T10:00:00Z',
  });
  const insertAs = async (client: TwoTeacherFixture['service'], row: object) => {
    const result = await client.from('lessons').insert(row).select('id').single();
    if (result.data) lessonIds.push(result.data.id);
    return result;
  };
  const activeLinks = async (teacherId: string, studentId: string) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .select('source')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    expect(error).toBeNull();
    return data ?? [];
  };
  /** Start (service role) and end a collaboration, as "End collaboration" does. */
  const endedCollaboration = async (teacherId: string, studentId: string) => {
    const link = await fx.service.rpc('ensure_teacher_student_link', {
      p_teacher_id: teacherId,
      p_student_id: studentId,
    });
    expect(link.error).toBeNull();
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    expect(error).toBeNull();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    untaught = await newStudent('untaught');
    formerA = await newStudent('former-a');
    formerB = await newStudent('former-b');
    await endedCollaboration(fx.teacherA.id, formerA.id);
    const old = await insertAs(fx.service, lessonFor(fx.teacherB.id, formerB.id));
    expect(old.error).toBeNull();
    oldLessonB = old.data?.id ?? '';
    const ended = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherB.id)
      .eq('student_id', formerB.id)
      .is('ended_at', null);
    expect(ended.error).toBeNull();
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (lessonIds.length > 0) {
      const { error } = await fx.service.from('lessons').delete().in('id', lessonIds);
      if (error) failures.push(`lessons: ${error.message}`);
    }
    if (shadowIds.length > 0) {
      const { error } = await fx.service.from('profiles').delete().in('id', shadowIds);
      if (error) failures.push(`shadows: ${error.message}`);
    }
    for (const user of users) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each([
    ['a student with no link', () => untaught.id],
    ["teacher A's former student", () => formerA.id],
    ["teacher A's current student", () => fx.studentA1.id],
  ])('teacher B cannot schedule %s, and no link appears', async (_case, studentId) => {
    const { error } = await insertAs(fx.teacherB.client, lessonFor(fx.teacherB.id, studentId()));
    expect(error?.code).toBe('42501');
    expect(await activeLinks(fx.teacherB.id, studentId())).toHaveLength(0);
  });

  it("re-sending an old lesson's teacher and student is refused and does not reopen the link", async () => {
    const { error } = await fx.teacherB.client
      .from('lessons')
      .update({ teacher_id: fx.teacherB.id, student_id: formerB.id, notes: 'po zakończeniu' })
      .eq('id', oldLessonB);
    // Refused outright: after the collaboration ended only a soft delete passes
    // (lib/access/ended-collaboration-lessons.rls.test.ts).
    expect(error?.code).toBe('42501');
    expect(await activeLinks(fx.teacherB.id, formerB.id)).toHaveLength(0);
  });

  it.each([
    ['a student with no link', () => untaught.id],
    ["teacher A's current student", () => fx.studentA1.id],
  ])('teacher B cannot move an old lesson to %s', async (_case, studentId) => {
    const { error } = await fx.teacherB.client
      .from('lessons')
      .update({ student_id: studentId() })
      .eq('id', oldLessonB);
    expect(error?.code).toBe('42501');
    const { data } = await fx.service
      .from('lessons')
      .select('student_id')
      .eq('id', oldLessonB)
      .single();
    expect(data?.student_id).toBe(formerB.id);
    expect(await activeLinks(fx.teacherB.id, studentId())).toHaveLength(0);
  });

  it('teacher A schedules an own student and a student they have just added', async () => {
    const own = await insertAs(fx.teacherA.client, lessonFor(fx.teacherA.id, fx.studentA1.id));
    expect(own.error).toBeNull();

    // The "add student" path (POST /api/users without e-mail): the profile trigger links it.
    const { data: shadow, error: shadowError } = await fx.teacherA.client
      .from('profiles')
      .insert({
        email: `rls-unlinked-shadow-${tag}@${RLS_EMAIL_DOMAIN}`,
        full_name: `RLS unlinked shadow ${tag}`,
        is_student: true,
        is_shadow: true,
      })
      .select('id')
      .single();
    expect(shadowError).toBeNull();
    if (shadow) shadowIds.push(shadow.id);
    const first = await insertAs(fx.teacherA.client, lessonFor(fx.teacherA.id, shadow?.id ?? ''));
    expect(first.error).toBeNull();
  });

  it.each([
    ['an admin', {}],
    ['an admin who also teaches', { is_teacher: true }],
  ])('%s assigns an unlinked student to teacher A through a lesson', async (who, extra) => {
    const admin = await createSignedInRlsUser(fx.service, 'admin', `unl-admin-${tag}`, extra);
    users.push(admin);
    const student = await newStudent(`assigned-${Object.keys(extra).length}`);

    const lesson = await insertAs(admin.client, lessonFor(fx.teacherA.id, student.id));
    expect({ who, error: lesson.error }).toEqual({ who, error: null });
    expect(await activeLinks(fx.teacherA.id, student.id)).toEqual([{ source: 'lesson' }]);

    const next = await insertAs(fx.teacherA.client, lessonFor(fx.teacherA.id, student.id));
    expect(next.error).toBeNull();
  });
});
