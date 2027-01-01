/**
 * The starter theory course (`20261231140000_theory_starter_course.sql`): one
 * shared course that every teacher gives to the students they teach and nobody
 * but its author and admins changes. An ordinary course stays with its author.
 *
 * studentA1 is taught by teacher A and, from the second half on, by teacher B
 * too; then teacher A stops.
 */
import '@/tests/helpers/no-log-persist';

import { grantCourseAccess } from '@/app/dashboard/theory/actions';
import { askTheoryQuestion } from '@/app/dashboard/theory/question-actions';
import { onlyTaughtBy } from '@/lib/services/theory-course-students';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

jest.mock('server-only', () => ({}));

describeIfRls('starter theory course', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let starter: string;
  let ordinary: string;
  let chapters: string[];

  const course = (title: string, values: Record<string, unknown>) =>
    seedRow(fx.service, 'theoretical_courses', {
      title: `RLS ${title}`,
      created_by: admin.id,
      is_published: true,
      ...values,
    });
  const chapter = (course_id: string, sort_order: number, is_published = true) =>
    seedRow(fx.service, 'theoretical_lessons', {
      course_id,
      sort_order,
      is_published,
      title: `RLS chapter ${sort_order}`,
    });
  const grant = (by: SeededUser, courseId: string, student: SeededUser, signedBy = by.id) =>
    by.client
      .from('theoretical_course_access')
      .insert({ course_id: courseId, profile_id: student.id, granted_by: signedBy });
  const accessSeenBy = async (who: SeededUser, courseId = starter) => {
    const { data, error } = await who.client
      .from('theoretical_course_access')
      .select('profile_id')
      .eq('course_id', courseId);
    if (error) throw new Error(error.message);
    return data.map((row) => row.profile_id);
  };
  const seenBy = async (who: SeededUser, table: string, student: SeededUser) => {
    const { data, error } = await who.client
      .from(table)
      .select('id')
      .eq('profile_id', student.id)
      .in('lesson_id', chapters);
    if (error) throw new Error(error.message);
    return data.length;
  };
  const noticesOf = async (who: SeededUser) => {
    const { data, error } = await fx.service
      .from('in_app_notifications')
      .select('entity_id')
      .eq('profile_id', who.id)
      .eq('notification_type', 'theory_question_asked');
    if (error) throw new Error(error.message);
    return data.map((row) => row.entity_id);
  };
  const ask = async (student: SeededUser, body: string) => {
    await actAs(student);
    const asked = await askTheoryQuestion(chapters[0], body);
    if ('error' in asked) throw new Error(asked.error);
    return asked.questionId;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture accounts are demo accounts, whose writes the actions refuse.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createSignedInRlsUser(fx.service, 'admin', `starter-${rlsRunId()}`, {
      is_development: false,
    });
    starter = await course('starter course', { is_starter: true });
    ordinary = await course('ordinary course', {});
    chapters = [await chapter(starter, 1), await chapter(starter, 2)];
    await chapter(starter, 3, false);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Chapters, access, progress and questions go with the course; notices with the accounts.
    const authors = [admin?.id, fx.teacherA.id, fx.teacherB.id].filter(Boolean);
    const { error } = await fx.service
      .from('theoretical_courses')
      .delete()
      .in('created_by', authors);
    const user = admin ? await fx.service.auth.admin.deleteUser(admin.userId) : { error: null };
    await fx.cleanup();
    if (error || user.error) throw new Error('starter course cleanup failed');
  }, 60_000);

  it('a teacher gives it to their own student, in their own name only', async () => {
    expect((await grant(fx.teacherA, starter, fx.studentA1, fx.teacherB.id)).error?.code).toBe(
      '42501'
    );
    expect((await grant(fx.teacherA, starter, fx.studentB1)).error?.code).toBe('42501');
    expect((await grant(fx.teacherA, starter, fx.studentA1)).error).toBeNull();
    await actAs(fx.teacherB);
    expect(await grantCourseAccess(starter, [fx.studentB1.id])).toEqual({ success: true });
    expect(await grantCourseAccess(starter, [fx.studentA1.id])).toMatchObject({ success: false });

    const read = await fx.studentA1.client.from('theoretical_courses').select('id');
    expect(read.data).toEqual([{ id: starter }]);
  });

  it('each teacher sees the access of their own students; the admin sees all', async () => {
    expect(await accessSeenBy(fx.teacherA)).toEqual([fx.studentA1.id]);
    expect(await accessSeenBy(fx.teacherB)).toEqual([fx.studentB1.id]);
    expect((await accessSeenBy(admin)).sort()).toEqual([fx.studentA1.id, fx.studentB1.id].sort());
  });

  it('nobody but the author and admins gives an ordinary course', async () => {
    expect((await grant(fx.teacherA, ordinary, fx.studentA1)).error?.code).toBe('42501');
    expect((await grant(admin, ordinary, fx.studentA1)).error).toBeNull();
    expect(await accessSeenBy(fx.teacherA, ordinary)).toEqual([]);
    const taken = await fx.teacherA.client
      .from('theoretical_course_access')
      .delete()
      .eq('course_id', ordinary)
      .select('id');
    expect(taken.data).toEqual([]);
  });

  it('a teacher changes neither the course nor its chapters', async () => {
    const renamed = { title: 'RLS taken over' };
    const edits = await Promise.all([
      fx.teacherA.client.from('theoretical_courses').update(renamed).eq('id', starter).select('id'),
      fx.teacherA.client
        .from('theoretical_lessons')
        .update(renamed)
        .eq('course_id', starter)
        .select('id'),
      fx.teacherA.client.from('theoretical_courses').delete().eq('id', starter).select('id'),
    ]);
    expect(edits.map((edit) => edit.data)).toEqual([[], [], []]);
    const added = await fx.teacherA.client
      .from('theoretical_lessons')
      .insert({ course_id: starter, title: 'RLS foreign chapter' });
    expect(added.error?.code).toBe('42501');
  });

  it('only an admin marks a course as the starter', async () => {
    const own = { title: 'RLS own course', created_by: fx.teacherA.id };
    const table = () => fx.teacherA.client.from('theoretical_courses');
    expect((await table().insert({ ...own, is_starter: true })).error?.code).toBe('42501');
    const plain = await table().insert(own).select('id').single();
    expect(plain.error).toBeNull();
    const id = plain.data!.id;
    expect((await table().update({ is_starter: true }).eq('id', id)).error?.code).toBe('42501');
    // Any other change of their own course still works.
    expect((await table().update({ description: 'x' }).eq('id', id)).error).toBeNull();

    const mark = (is_starter: boolean) =>
      admin.client.from('theoretical_courses').update({ is_starter }).eq('id', id);
    expect((await mark(true)).error).toBeNull();
    expect((await table().update({ is_starter: false }).eq('id', id)).error?.code).toBe('42501');
    expect((await mark(false)).error).toBeNull();
  });

  it('a teacher reads published chapters and no draft of somebody else', async () => {
    const draft = await course('draft course', {});
    await updateRow(fx.service, 'theoretical_courses', draft, { is_published: false });
    await chapter(draft, 1);
    const courses = await fx.teacherA.client
      .from('theoretical_courses')
      .select('id')
      .in('id', [starter, draft]);
    expect(courses.data).toEqual([{ id: starter }]);
    const read = await fx.teacherA.client
      .from('theoretical_lessons')
      .select('id')
      .in('course_id', [starter, draft])
      .order('sort_order');
    expect(read.data?.map((row) => row.id)).toEqual(chapters);
  });

  it('progress and the next chapter belong to the teacher of the student', async () => {
    const unlock = (who: SeededUser) =>
      who.client.rpc('theory_unlock_next_lesson', {
        p_course_id: starter,
        p_profile_id: fx.studentA1.id,
      });
    expect((await unlock(fx.teacherB)).error?.code).toBe('42501');
    expect(await unlock(fx.teacherA)).toMatchObject({ data: chapters[1], error: null });
    expect(await seenBy(fx.teacherA, 'theoretical_lesson_progress', fx.studentA1)).toBe(1);
    expect(await seenBy(fx.teacherB, 'theoretical_lesson_progress', fx.studentA1)).toBe(0);
  });

  it("a question goes to the student's teacher, who answers it", async () => {
    const question = await ask(fx.studentA1, 'Which finger goes first?');
    expect(await noticesOf(fx.teacherA)).toEqual([question]);
    expect(await noticesOf(fx.teacherB)).toEqual([]);
    expect(await noticesOf(admin)).toEqual([]);

    const answer = (who: SeededUser) =>
      who.client.rpc('theory_answer_question', { p_question_id: question, p_answer: 'The first.' });
    expect(await seenBy(fx.teacherB, 'theoretical_lesson_questions', fx.studentA1)).toBe(0);
    expect((await answer(fx.teacherB)).error?.code).toBe('42501');
    expect(await seenBy(fx.teacherA, 'theoretical_lesson_questions', fx.studentA1)).toBe(1);
    expect(await answer(fx.teacherA)).toMatchObject({ data: true, error: null });
  });

  it('two teachers of one student run the course for them together', async () => {
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
      source: 'manual',
    });
    expect((await accessSeenBy(fx.teacherB)).sort()).toEqual(
      [fx.studentA1.id, fx.studentB1.id].sort()
    );
    const question = await ask(fx.studentA1, 'And the second one?');
    expect(await noticesOf(fx.teacherA)).toContain(question);
    expect(await noticesOf(fx.teacherB)).toEqual([question]);
  });

  it('a teacher who no longer teaches the student sees and changes nothing of theirs', async () => {
    const ended = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date(Date.now() + 60_000).toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .select('id');
    expect(ended.error).toBeNull();
    expect(ended.data).toHaveLength(1);

    expect(await accessSeenBy(fx.teacherA)).toEqual([]);
    expect(await seenBy(fx.teacherA, 'theoretical_lesson_progress', fx.studentA1)).toBe(0);
    expect(await seenBy(fx.teacherA, 'theoretical_lesson_questions', fx.studentA1)).toBe(0);
    await actAs(fx.teacherA);
    expect(await onlyTaughtBy(fx.teacherA.id, [fx.studentA1, fx.studentB1])).toEqual([]);
    await actAs(fx.teacherB);
    expect(await onlyTaughtBy(fx.teacherB.id, [fx.studentA1])).toEqual([fx.studentA1]);

    const taken = (who: SeededUser) =>
      who.client
        .from('theoretical_course_access')
        .delete()
        .eq('course_id', starter)
        .eq('profile_id', fx.studentA1.id)
        .select('profile_id');
    expect((await taken(fx.teacherA)).data).toEqual([]);
    // The student keeps the course until the teacher they still have takes it.
    expect((await taken(fx.teacherB)).data).toEqual([{ profile_id: fx.studentA1.id }]);
    const read = await fx.studentA1.client
      .from('theoretical_courses')
      .select('id')
      .eq('id', starter);
    expect(read.data).toEqual([]);
  });

  it('a question goes to the author when the account of the only teacher is off', async () => {
    const setActive = (is_active: boolean) =>
      updateRow(fx.service, 'profiles', fx.teacherB.id, { is_active });
    const before = await noticesOf(fx.teacherB);
    await setActive(false);
    try {
      const question = await ask(fx.studentB1, 'Is my teacher away?');
      expect(await noticesOf(admin)).toEqual([question]);
      expect(await noticesOf(fx.teacherB)).toEqual(before);
    } finally {
      await setActive(true);
    }
  });

  it('a question of a student without a teacher goes to the author', async () => {
    const ended = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date(Date.now() + 60_000).toISOString() })
      .eq('student_id', fx.studentB1.id)
      .select('id');
    expect(ended.data).toHaveLength(1);
    const question = await ask(fx.studentB1, 'Is anybody there?');
    expect(await noticesOf(admin)).toContain(question);
  });

  it('an unpublished starter course is out of every teacher’s hands', async () => {
    await updateRow(fx.service, 'theoretical_courses', starter, { is_published: false });
    expect((await grant(fx.teacherB, starter, fx.studentA1)).error?.code).toBe('42501');
  });
});
