/**
 * What a parent reads about their child on the real database: practice of the
 * last days, the lessons to come and the latest note, and none of it about the
 * child's sibling or another family's child. How rows turn into days and
 * names: parent-health-queries.edge.unit.test.ts.
 *
 * @see lib/services/parent-health-queries.ts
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
import { withRowCap } from '@/lib/testing/rls/only-rows';
import {
  getStudentLatestNote,
  getStudentPracticeHistory,
  getStudentUpcomingLessons,
} from './parent-health-queries';

type Account = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('parent health reads — the chosen child only', () => {
  let fx: TwoTeacherFixture;
  let parent: Account;
  let otherParent: Account;
  /** The second child of the same parent, also taught by teacher A. */
  let sibling: Account;
  /** Accounts made beside the fixture. */
  const extraUserIds: string[] = [];

  const make = async (tag: string, row: Record<string, unknown>) => {
    const user = await createRlsUser(fx.service, 'student', `health-${tag}`, row);
    extraUserIds.push(user.userId);
    return user;
  };
  /** A lesson of teacher A with student A1. */
  const lesson = (scheduled_at: string, row: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS health lesson',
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
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { full_name: 'RLS Teacher A' });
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

  it('practice: from midnight in Warsaw six days back (summer time)', async () => {
    const now = new Date('2026-07-10T12:00:00Z');
    const song_id = await fx.seedSong('health');
    const practised = (student_id: string, created_at: string, duration_minutes: number) =>
      seedRow(fx.service, 'practice_sessions', {
        student_id,
        created_at,
        duration_minutes,
        song_id,
      });
    // 4 July starts in Warsaw at 22:00 UTC on the 3rd.
    await practised(fx.studentA1.id, '2026-07-03T21:59:59Z', 90);
    await practised(fx.studentA1.id, '2026-07-03T22:00:00Z', 10);
    await practised(fx.studentA1.id, '2026-07-10T08:00:00Z', 15);
    await practised(sibling.id, '2026-07-10T08:00:00Z', 40);

    const minutes = async (childId: string, days?: number) =>
      (await getStudentPracticeHistory(childId, now, days)).map((day) => day.minutes);
    await actAs(parent);
    expect(await minutes(fx.studentA1.id)).toEqual([10, 0, 0, 0, 0, 0, 15]);
    expect(await minutes(fx.studentA1.id, 8)).toEqual([90, 10, 0, 0, 0, 0, 0, 15]);
    // Sessions from before the window must not take the place of the newest in a cut answer.
    const cut = await withRowCap('practice_sessions', 2, () => minutes(fx.studentA1.id));
    expect(cut).toEqual([10, 0, 0, 0, 0, 0, 15]);
    const cutDay = await withRowCap('practice_sessions', 1, () => minutes(fx.studentA1.id, 1));
    expect(cutDay).toEqual([15]);
    expect(await minutes(sibling.id)).toEqual([0, 0, 0, 0, 0, 0, 40]);
    const [today] = await getStudentPracticeHistory(fx.studentA1.id, now, 1);
    expect(today).toMatchObject({ minutes: 15, songs: [expect.stringContaining('RLS health')] });
    await actAs(otherParent);
    expect(await minutes(fx.studentA1.id)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('upcoming lessons: the next three, soonest first, without deleted and past ones', async () => {
    const ids: string[] = [];
    for (const month of ['04', '02', '03', '01']) {
      ids.push(await lesson(`2035-${month}-01T10:00:00Z`));
    }
    await lesson('2034-01-01T10:00:00Z', { deleted_at: '2026-01-01T00:00:00Z' });
    await lesson('2034-01-02T10:00:00Z', { student_id: sibling.id });
    const upcoming = async (limit?: number) =>
      (await getStudentUpcomingLessons(fx.studentA1.id, limit)).map((row) => row.id);

    await actAs(parent);
    expect(await upcoming()).toEqual([ids[3], ids[1], ids[2]]);
    expect(await upcoming(1)).toEqual([ids[3]]);
    await actAs(otherParent);
    expect(await upcoming()).toEqual([]);
    // A parent gets the teacher's name from child_teacher_names, not from here; the teacher reads it.
    await actAs(fx.teacherA);
    expect((await getStudentUpcomingLessons(fx.studentA1.id))[0]).toEqual({
      id: ids[3],
      scheduledAt: '2035-01-01T10:00:00+00:00',
      title: 'RLS health lesson',
      teacherId: fx.teacherA.id,
      teacherName: 'RLS Teacher A',
    });
  });

  it('latest note: the newest one from a lesson that has been, not empty nor deleted', async () => {
    const now = new Date('2026-06-15T12:00:00Z');
    await lesson('2026-05-01T10:00:00Z', { notes: 'older' });
    const lessonId = await lesson('2026-06-01T10:00:00Z', { notes: 'Ćwicz akord F' });
    await lesson('2026-06-02T10:00:00Z', { notes: '' });
    await lesson('2026-06-03T10:00:00Z', { notes: null });
    await lesson('2026-06-04T10:00:00Z', { notes: 'deleted', deleted_at: now.toISOString() });
    await lesson('2026-06-05T10:00:00Z', { notes: 'of the sibling', student_id: sibling.id });
    await lesson('2026-06-16T10:00:00Z', { notes: 'a plan' });
    const latest = () => getStudentLatestNote(fx.studentA1.id, now);
    const note = { lessonId, note: 'Ćwicz akord F', lessonDate: '2026-06-01T10:00:00+00:00' };

    await actAs(parent);
    expect(await latest()).toMatchObject(note);
    await actAs(otherParent);
    expect(await latest()).toBeNull();
    await actAs(fx.teacherA);
    const teacher = { teacherId: fx.teacherA.id, teacherName: 'RLS Teacher A' };
    expect(await latest()).toEqual({ ...note, ...teacher });
  });
});
