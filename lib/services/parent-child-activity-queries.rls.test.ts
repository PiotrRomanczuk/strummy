/**
 * What a parent reads about their child's homework and past lessons on the real
 * database: which rows, in which order, how many, and none of a sibling or of
 * another family. Warsaw day edges, mapping of gaps and failed reads:
 * parent-child-activity-queries.edge.unit.test.ts.
 *
 * @see lib/services/parent-child-activity-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getChildAssignments, getChildPastLessons } from './parent-child-activity-queries';

type Account = Awaited<ReturnType<typeof createRlsUser>>;

// Already 16 November in Warsaw.
const NOW = new Date('2026-11-15T23:30:00Z');
const DELETED = { deleted_at: '2026-11-10T00:00:00Z' };

describeIfRls('parent: homework and past lessons of the chosen child', () => {
  let fx: TwoTeacherFixture;
  let parent: Account;
  let otherParent: Account;
  /** The second child of the same parent, also taught by teacher A. */
  let sibling: Account;
  /** Accounts made beside the fixture. */
  const extraUserIds: string[] = [];

  const make = async (tag: string, row: Record<string, unknown>) => {
    const user = await createRlsUser(fx.service, 'student', `activity-${tag}`, row);
    extraUserIds.push(user.userId);
    return user;
  };
  const homework = (
    title: string | null,
    status: string,
    due: string | null,
    row: Record<string, unknown> = {}
  ) =>
    seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title,
      status,
      due_date: due,
      description: 'For the student only',
      ...row,
    });
  const lesson = (scheduled_at: string, row: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS activity lesson',
      notes: 'For the teacher only',
      status: 'COMPLETED',
      scheduled_at,
      ...row,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const role = { is_student: false, is_parent: true };
    parent = await make('parent', role);
    otherParent = await make('other-parent', role);
    sibling = await make('sibling', { parent_id: parent.id });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { parent_id: otherParent.id });
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    // The children go first: a parent's profile is referenced by the child's.
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    for (const userId of extraUserIds.reverse()) {
      const { error } = await fx.service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('homework: open first by due date, then the latest finished, without cancelled and deleted', async () => {
    const id = {
      doneOld: await homework('done old', 'completed', '2026-10-01'),
      undated: await homework(null, 'in_progress', null),
      today: await homework('today', 'in_progress', '2026-11-16'),
      doneUndated: await homework('done undated', 'completed', null),
      late: await homework('late', 'not_started', '2026-11-15'),
      doneNew: await homework('done new', 'completed', '2026-11-05'),
      marked: await homework('marked overdue', 'overdue', '2026-11-01'),
    };
    await homework('cancelled', 'cancelled', '2026-11-20');
    await homework('deleted', 'not_started', '2026-11-20', DELETED);
    await homework('deleted done', 'completed', '2026-11-06', DELETED);
    await homework('of the sibling', 'not_started', '2026-11-20', { student_id: sibling.id });
    const item = (
      key: keyof typeof id,
      title: string | null,
      status: string,
      due: string | null
    ) => ({
      id: id[key],
      title,
      status,
      dueDate: due,
    });

    await actAs(parent);
    expect(await getChildAssignments(fx.studentA1.id, NOW)).toEqual([
      item('marked', 'marked overdue', 'overdue', '2026-11-01'),
      item('late', 'late', 'overdue', '2026-11-15'),
      item('today', 'today', 'in_progress', '2026-11-16'),
      item('undated', null, 'in_progress', null),
      item('doneNew', 'done new', 'completed', '2026-11-05'),
      item('doneOld', 'done old', 'completed', '2026-10-01'),
      item('doneUndated', 'done undated', 'completed', null),
    ]);
  });

  it('homework: a long history leaves the open one in, and eight are shown', async () => {
    const child = await make('busy', { parent_id: parent.id });
    for (let month = 1; month <= 9; month++) {
      await homework(`done ${month}`, 'completed', `2026-0${month}-01`, { student_id: child.id });
    }
    await homework('current', 'in_progress', '2026-01-15', { student_id: child.id });

    await actAs(parent);
    const titles = (await getChildAssignments(child.id, NOW)).map((row) => row.title);
    expect(titles).toEqual(['current', ...[9, 8, 7, 6, 5, 4, 3].map((month) => `done ${month}`)]);
  });

  it('past lessons: the five before now, newest first, without deleted ones and notes', async () => {
    const past: string[] = [];
    // Not in date order, so the order comes from the query.
    for (const date of ['03', '01', '05', '02', '06', '04']) {
      past[Number(date)] = await lesson(`2026-10-${date}T10:00:00Z`);
    }
    await updateRow(fx.service, 'lessons', past[6], { title: null, status: 'CANCELLED' });
    await lesson(NOW.toISOString());
    await lesson('2026-11-20T10:00:00Z', { status: 'SCHEDULED' });
    await lesson('2026-10-07T10:00:00Z', DELETED);
    await lesson('2026-10-08T10:00:00Z', { student_id: sibling.id });

    const shown = (date: number, title: string | null, status: string) => ({
      id: past[date],
      scheduledAt: `2026-10-0${date}T10:00:00+00:00`,
      title,
      status,
    });
    await actAs(parent);
    expect(await getChildPastLessons(fx.studentA1.id, NOW)).toEqual([
      shown(6, null, 'CANCELLED'),
      ...[5, 4, 3, 2].map((date) => shown(date, 'RLS activity lesson', 'COMPLETED')),
    ]);
  });

  it('a parent of another family reads the work of their own child and nothing of this one', async () => {
    const ofB = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    await homework('of this family', 'not_started', '2026-11-20');
    await lesson('2026-10-09T10:00:00Z');
    const homeworkId = await homework('of family B', 'not_started', '2026-11-20', ofB);
    const lessonId = await lesson('2026-10-09T10:00:00Z', { ...ofB, title: 'Lesson of family B' });

    await actAs(otherParent);
    // Their own rows first: a failed read answers with an empty list too.
    expect(await getChildAssignments(fx.studentB1.id, NOW)).toEqual([
      { id: homeworkId, title: 'of family B', status: 'not_started', dueDate: '2026-11-20' },
    ]);
    expect(await getChildPastLessons(fx.studentB1.id, NOW)).toEqual([
      {
        id: lessonId,
        scheduledAt: '2026-10-09T10:00:00+00:00',
        title: 'Lesson of family B',
        status: 'COMPLETED',
      },
    ]);
    expect(await getChildAssignments(fx.studentA1.id, NOW)).toEqual([]);
    expect(await getChildPastLessons(fx.studentA1.id, NOW)).toEqual([]);
  });
});
