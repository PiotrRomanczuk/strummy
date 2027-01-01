/**
 * The lesson list on the real database: who sees which lessons, in what order, that
 * the pages together hold every lesson exactly once, and that the totals beside
 * the filters match them. The mocked suite checks which filters are asked for; the
 * order of equal rows and the counts exist only here.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  getLessonsBreakdown,
  getRecentLessons,
  type LessonsFilters,
  type LessonsSortValue,
  type LessonViewer,
} from './lessons-queries';

type Login = { email: string; password: string; id: string; userId: string };
type Seed = { title: string | null; scheduled_at: string; status: string };

const TEACHER: LessonViewer = { isAdmin: false, isTeacher: true, isStudent: false };
const STUDENT: LessonViewer = { isAdmin: false, isTeacher: false, isStudent: true };
const ADMIN: LessonViewer = { isAdmin: true, isTeacher: false, isStudent: false };

/** Only this suite puts lessons into this year. */
const YEAR = 2041;
const PAGE = 7;

/** 48 lessons, eight at a time at the same hour, four of them without a title. */
const LESSONS: Seed[] = Array.from({ length: 48 }, (_, i) => ({
  title: i % 2 ? null : 'Akordy',
  scheduled_at: `${YEAR}-03-0${1 + Math.floor(i / 8)}T15:00:00+00:00`,
  status: ['SCHEDULED', 'COMPLETED', 'COMPLETED', 'CANCELLED'][i % 4],
}));

describeIfRls('lesson list on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;

  const insert = async (teacherId: string, studentId: string, rows: Record<string, unknown>[]) => {
    const { error } = await fx.service
      .from('lessons')
      .insert(rows.map((row) => ({ teacher_id: teacherId, student_id: studentId, ...row })));
    expect(error).toBeNull();
  };

  const wholeList = async (userId: string, viewer: LessonViewer, filters: LessonsFilters = {}) => {
    const rows = [];
    for (let page = 1; ; page++) {
      const next = await getRecentLessons(userId, viewer, { year: YEAR, ...filters, page }, PAGE);
      if (next.length === 0) return rows;
      rows.push(...next);
    }
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `lesson-list-${Date.now()}`);
    await insert(fx.teacherA.id, fx.studentA1.id, LESSONS);
    await insert(fx.teacherB.id, fx.studentB1.id, [
      { title: 'Druga klasa', scheduled_at: `${YEAR}-03-02T10:00:00Z` },
    ]);
    // Never listed: a deleted lesson, and the last and first moment of the years around.
    await insert(fx.teacherA.id, fx.studentA1.id, [
      { scheduled_at: `${YEAR}-03-02T11:00:00Z`, deleted_at: new Date().toISOString() },
      { scheduled_at: `${YEAR - 1}-12-31T23:59:59Z` },
      { scheduled_at: `${YEAR + 1}-01-01T00:00:00Z` },
    ]);
  }, 60_000);

  // Lessons go with the accounts.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it.each<LessonsSortValue>([
    'newest',
    'oldest',
    'title_asc',
    'title_desc',
    'status_asc',
    'status_desc',
  ])('sorted by %s, the pages hold every lesson exactly once', async (sort) => {
    await actAs(fx.teacherA);
    const rows = await wholeList(fx.teacherA.id, TEACHER, { sort });
    expect(rows).toHaveLength(LESSONS.length);
    expect(new Set(rows.map((row) => row.id)).size).toBe(LESSONS.length);
  });

  it('sorts by date both ways', async () => {
    await actAs(fx.teacherA);
    const dates = LESSONS.map((lesson) => lesson.scheduled_at);
    const listed = async (sort: LessonsSortValue) =>
      (await wholeList(fx.teacherA.id, TEACHER, { sort })).map((row) => row.scheduledAt);
    expect(await listed('oldest')).toEqual(dates);
    expect(await listed('newest')).toEqual([...dates].reverse());
  });

  it.each<LessonsSortValue>(['title_asc', 'title_desc'])(
    'puts lessons without a title last when sorted by %s',
    async (sort) => {
      await actAs(fx.teacherA);
      const titles = (await wholeList(fx.teacherA.id, TEACHER, { sort })).map((row) => row.title);
      expect(titles.slice(0, 24)).toEqual(Array(24).fill('Akordy'));
      expect(titles.slice(24)).toEqual(Array(24).fill(null));
    }
  );

  it.each([
    ['a teacher: their own', () => fx.teacherA, TEACHER, 48],
    ['another teacher: theirs', () => fx.teacherB, TEACHER, 1],
    ['a student: the ones they attend', () => fx.studentA1, STUDENT, 48],
    ['another student: theirs', () => fx.studentB1, STUDENT, 1],
    ["an admin: every teacher's", () => admin, ADMIN, 49],
  ])('shows %s', async (_who, who, viewer, expected) => {
    const { id } = who();
    await actAs(who());
    expect(await wholeList(id, viewer)).toHaveLength(expected);
    expect((await getLessonsBreakdown(id, viewer, { year: YEAR })).total).toBe(expected);
  });

  it('counts per status what the filter then lists', async () => {
    await actAs(fx.teacherA);
    const { total, byStatus } = await getLessonsBreakdown(fx.teacherA.id, TEACHER, { year: YEAR });
    expect({ total, byStatus }).toEqual({
      total: 48,
      byStatus: { scheduled: 12, completed: 24, cancelled: 12 },
    });
    for (const [status, count] of Object.entries(byStatus)) {
      const rows = await wholeList(fx.teacherA.id, TEACHER, { statuses: [status] });
      expect(rows.map((row) => row.status)).toEqual(Array(count).fill(status.toUpperCase()));
    }
  });
});
