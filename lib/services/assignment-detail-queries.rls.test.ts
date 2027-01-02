/**
 * The homework page's reads on the real database: who gets the homework and what
 * is in it, and which entries its timeline lists. Missing values and failed
 * queries: __tests__/assignment-detail-queries.test.ts. The week of practice:
 * lib/testing/rls/practice-days.rls.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getAssignmentDetail, getAssignmentHistory } from './assignment-detail-queries';

describeIfRls('homework page queries on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  let homework: string;
  let other: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `homework-${Date.now().toString(36)}`);
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { full_name: 'Sarah Homework' });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { full_name: 'Emma Homework' });
    songId = await fx.seedSong('homework');
    await updateRow(fx.service, 'songs', songId, { author: 'Trad', chords: 'C F G' });
    const pair = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
    homework = await seedRow(fx.service, 'assignments', {
      ...pair,
      title: 'RLS whole homework',
      description: 'Graj powoli',
      status: 'completed',
      due_date: '2031-05-20',
      song_id: songId,
      lesson_id: fx.lessonA.id,
      checklist: [{ id: 'a', text: 'Intro', done: true }],
      chord_drill: { chord_ids: ['C-open', 'Am-open'] },
      chord_drill_result: { score: 1, total: 2, completed_at: '2031-05-19T10:00:00Z' },
      daily_target_minutes: 15,
      submission_type: 'audio',
    });
    other = await seedRow(fx.service, 'assignments', { ...pair, title: 'RLS other homework' });
  }, 60_000);

  // Homework and its history go with the accounts.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  describe('getAssignmentDetail', () => {
    it.each([
      ['its teacher', () => fx.teacherA],
      ['its student', () => fx.studentA1],
      ['an admin', () => admin],
    ])('gives %s the whole homework', async (_who, who) => {
      const { data: stored } = await fx.service
        .from('assignments')
        .select('created_at, updated_at, song:songs(title), lesson:lessons(scheduled_at)')
        .eq('id', homework)
        .single<{
          created_at: string;
          updated_at: string;
          song: { title: string };
          lesson: { scheduled_at: string };
        }>();
      await actAs(who());
      expect(await getAssignmentDetail(homework)).toEqual({
        id: homework,
        title: 'RLS whole homework',
        description: 'Graj powoli',
        status: 'completed',
        dueDate: '2031-05-20',
        teacherId: fx.teacherA.id,
        studentId: fx.studentA1.id,
        studentName: 'Emma Homework',
        studentEmail: fx.studentA1.email,
        teacherName: 'Sarah Homework',
        song: { id: songId, title: stored?.song.title, author: 'Trad', chords: 'C F G' },
        lesson: { id: fx.lessonA.id, scheduledAt: stored?.lesson.scheduled_at },
        checklist: [{ id: 'a', text: 'Intro', done: true }],
        chordDrill: { chord_ids: ['C-open', 'Am-open'] },
        chordDrillResult: { score: 1, total: 2, completed_at: '2031-05-19T10:00:00Z' },
        dailyTargetMinutes: 15,
        submissionType: 'audio',
        createdAt: stored?.created_at,
        updatedAt: stored?.updated_at,
      });
    });

    it.each([
      ['another teacher', () => actAs(fx.teacherB)],
      ['another student', () => actAs(fx.studentB1)],
      ['a signed-out visitor', async () => actAsAnonymous()],
    ])('gives %s nothing', async (_who, signIn) => {
      await signIn();
      expect(await getAssignmentDetail(homework)).toBeNull();
    });

    it('does not give deleted homework, not even to an admin', async () => {
      const gone = await seedRow(fx.service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS deleted homework',
      });
      await actAs(admin);
      expect((await getAssignmentDetail(gone))?.id).toBe(gone);
      await updateRow(fx.service, 'assignments', gone, { deleted_at: new Date().toISOString() });
      expect(await getAssignmentDetail(gone)).toBeNull();
    });
  });

  describe('getAssignmentHistory', () => {
    it('lists the ten latest changes of this homework, newest first', async () => {
      const on = (day: number) => `2031-05-${String(day).padStart(2, '0')}T10:00:00+00:00`;
      // Not in the order of their dates.
      for (const day of [7, 2, 11, 4, 9, 1, 6, 12, 3, 10, 5, 8]) {
        await seedRow(fx.service, 'assignment_history', {
          assignment_id: homework,
          change_type: 'status_changed',
          previous_data: { status: 'not_started' },
          new_data: { status: 'in_progress', day },
          changed_at: on(day),
        });
      }
      await seedRow(fx.service, 'assignment_history', {
        assignment_id: other,
        change_type: 'status_changed',
        new_data: { status: 'completed' },
        changed_at: on(20),
      });

      // An admin may read the history of every homework.
      await actAs(admin);
      const listed = await getAssignmentHistory(homework);
      expect(listed).toEqual(
        [12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((day) => ({
          id: expect.any(String),
          changeType: 'status_changed',
          label: 'Status changed to in progress',
          changedAt: on(day),
          previousData: { status: 'not_started' },
          newData: { status: 'in_progress', day },
        }))
      );
      expect((await getAssignmentHistory(other))[0].newData).toEqual({ status: 'completed' });
    });
  });
});
