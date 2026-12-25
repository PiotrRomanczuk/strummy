/**
 * Whose profile a student reads (`profiles_select_own_teacher`): a teacher they
 * work with now, or one who gave them a lesson that still exists.
 *
 * The collaboration alone used not to count. A teacher who added a student and
 * gave homework before the first lesson had no name on that homework.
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
import { getAssignmentDetail } from '@/lib/services/assignment-detail-queries';
import { getStudentHomeActivity } from '@/lib/services/student-home-repertoire-queries';

describeIfRls('a student reads the profile of their own teacher', () => {
  let fx: TwoTeacherFixture;
  /** Teacher A's student: homework, no lesson yet. */
  let novice: SeededUser;
  let homework = '';

  const readsProfileOf = async (reader: SeededUser, teacher: SeededUser) => {
    const { data, error } = await reader.client.from('profiles').select('id').eq('id', teacher.id);
    expect(error).toBeNull();
    return (data ?? []).length === 1;
  };
  const setEnded = async (student: SeededUser, ended_at: string | null) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', student.id)
      .select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  };
  /** Runs `check` while the student's collaboration with teacher A is ended. */
  const whileEnded = async (student: SeededUser, check: () => Promise<void>) => {
    await setEnded(student, new Date().toISOString());
    try {
      await check();
    } finally {
      await setEnded(student, null);
    }
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    novice = await createSignedInRlsUser(fx.service, 'student', `novice-${Date.now()}`);
    const pair = { teacher_id: fx.teacherA.id, student_id: novice.id };
    await seedRow(fx.service, 'teacher_student_links', { ...pair, source: 'manual' });
    homework = await seedRow(fx.service, 'assignments', { ...pair, title: 'Before lesson one' });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (novice) await fx.service.auth.admin.deleteUser(novice.userId);
    await fx.cleanup();
  });

  it('homework given before the first lesson says who gave it', async () => {
    const { data } = await fx.service
      .from('profiles')
      .select('full_name')
      .eq('id', fx.teacherA.id)
      .single();
    const teacherName = (data as { full_name: string }).full_name;
    expect(teacherName).toBeTruthy();

    await actAs(novice);
    expect(await getAssignmentDetail(homework)).toMatchObject({ teacherName });
    expect(JSON.stringify(await getStudentHomeActivity(novice.id))).toContain(teacherName);
  });

  it('only the teacher they work with, not every teacher', async () => {
    expect(await readsProfileOf(novice, fx.teacherA)).toBe(true);
    expect(await readsProfileOf(novice, fx.teacherB)).toBe(false);
    expect(await readsProfileOf(fx.studentB1, fx.teacherA)).toBe(false);
  });

  it('an ended collaboration without a lesson no longer counts', async () => {
    await whileEnded(novice, async () => {
      expect(await readsProfileOf(novice, fx.teacherA)).toBe(false);
    });
  });

  it('a past lesson still counts after the collaboration ended, until it is deleted', async () => {
    const student = fx.studentA1;
    const setDeleted = async (deleted_at: string | null) => {
      const { error } = await fx.service
        .from('lessons')
        .update({ deleted_at })
        .eq('id', fx.lessonA.id);
      expect(error).toBeNull();
    };
    await whileEnded(student, async () => {
      expect(await readsProfileOf(student, fx.teacherA)).toBe(true);
      await setDeleted(new Date().toISOString());
      expect(await readsProfileOf(student, fx.teacherA)).toBe(false);
    });
    // Working together again: the collaboration is enough, the lesson is still deleted.
    expect(await readsProfileOf(student, fx.teacherA)).toBe(true);
    await setDeleted(null);
  });
});
