/**
 * The lesson list on the real database: who sees which lessons, in what order, that
 * the pages together hold every lesson exactly once, and that the totals beside
 * the filters match them. Then the calendar grid, which reads a window of time.
 * Missing values and failed queries: __tests__/lessons-queries.test.ts.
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
import { withOnlyRows, withRowCap } from '@/lib/testing/rls/only-rows';
import {
  getLessonsBreakdown,
  getLessonsInRange,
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

  /** Every lesson of this suite, the ones that no list may show included. */
  const lessonIds: string[] = [];
  const insert = async (teacherId: string, studentId: string, rows: Record<string, unknown>[]) => {
    const { data, error } = await fx.service
      .from('lessons')
      .insert(rows.map((row) => ({ teacher_id: teacherId, student_id: studentId, ...row })))
      .select('id');
    expect(error).toBeNull();
    lessonIds.push(...(data ?? []).map(({ id }) => id as string));
  };
  /**
   * An admin sees everybody's lessons, also those of another run on the shared
   * database: their reads are narrowed to this suite's. The others read as they are.
   */
  const ownRows = <T>(viewer: LessonViewer, run: () => Promise<T>) =>
    viewer.isAdmin ? withOnlyRows('lessons', lessonIds, run) : run();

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
    await ownRows(viewer, async () => {
      expect(await wholeList(id, viewer)).toHaveLength(expected);
      expect((await getLessonsBreakdown(id, viewer, { year: YEAR })).total).toBe(expected);
    });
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

  // The API hands out at most 1000 rows; here five, to show it without as many lessons.
  it('counts lessons beyond the number of rows one request returns', async () => {
    await actAs(fx.teacherA);
    const count = () => getLessonsBreakdown(fx.teacherA.id, TEACHER, { year: YEAR });
    expect((await withRowCap('lessons', 5, count)).total).toBe(48);
  });

  it('sorts by status in the order a lesson goes through them, and back', async () => {
    await actAs(fx.teacherA);
    const statuses = async (sort: LessonsSortValue) =>
      (await wholeList(fx.teacherA.id, TEACHER, { sort })).map((row) => row.status);
    const scheduled = Array(12).fill('SCHEDULED');
    const completed = Array(24).fill('COMPLETED');
    const cancelled = Array(12).fill('CANCELLED');
    expect(await statuses('status_asc')).toEqual([...scheduled, ...completed, ...cancelled]);
    expect(await statuses('status_desc')).toEqual([...cancelled, ...completed, ...scheduled]);
  });

  it.each<LessonsSortValue>(['title_asc', 'title_desc'])(
    'sorted by %s, lessons with one title go newest first',
    async (sort) => {
      await actAs(fx.teacherA);
      const dates = (await wholeList(fx.teacherA.id, TEACHER, { sort })).map(
        (row) => row.scheduledAt
      );
      const newestFirst = (isTitled: boolean) =>
        LESSONS.filter(({ title }) => (title !== null) === isTitled)
          .map((lesson) => lesson.scheduled_at)
          .reverse();
      expect(dates).toEqual([...newestFirst(true), ...newestFirst(false)]);
    }
  );

  it('an order it does not know is newest first', async () => {
    await actAs(fx.teacherA);
    const list = (sort?: LessonsSortValue) => wholeList(fx.teacherA.id, TEACHER, { sort });
    const byDefault = await list();
    expect(byDefault.map((row) => row.scheduledAt)).toEqual(
      LESSONS.map((lesson) => lesson.scheduled_at).reverse()
    );
    expect(await list('nonsense' as LessonsSortValue)).toEqual(byDefault);
  });

  it('several statuses together, and none chosen means all', async () => {
    await actAs(fx.teacherA);
    const statuses = async (chosen: string[]) =>
      (await wholeList(fx.teacherA.id, TEACHER, { statuses: chosen, sort: 'status_asc' })).map(
        (row) => row.status
      );
    expect(await statuses(['scheduled', 'CANCELLED'])).toEqual([
      ...Array(12).fill('SCHEDULED'),
      ...Array(12).fill('CANCELLED'),
    ]);
    expect(await statuses([])).toHaveLength(48);
  });

  it('without a year, lists and counts every year', async () => {
    await actAs(fx.teacherA);
    // The 48, the two in the years around, and the fixture's own lesson of today.
    expect(await getRecentLessons(fx.teacherA.id, TEACHER, {}, 100)).toHaveLength(51);
    expect((await getLessonsBreakdown(fx.teacherA.id, TEACHER)).total).toBe(51);
  });

  it('a page holds 60 lessons unless told otherwise, and page 0 is the first', async () => {
    const year = YEAR + 5;
    await insert(
      fx.teacherB.id,
      fx.studentB1.id,
      Array.from({ length: 61 }, (_, i) => ({
        scheduled_at: new Date(Date.UTC(year, 0, 1 + i, 12)).toISOString(),
      }))
    );
    await actAs(fx.teacherB);
    const page = (number?: number) =>
      getRecentLessons(fx.teacherB.id, TEACHER, { year, page: number });
    const first = await page();
    expect(first).toHaveLength(60);
    expect(await page(0)).toEqual(first);
    expect((await page(2)).map((row) => new Date(row.scheduledAt).toISOString())).toEqual([
      `${year}-01-01T12:00:00.000Z`,
    ]);
  });

  // An admin's session may read every lesson, so here only the query narrows the list.
  it.each([
    ['teacher', TEACHER, () => fx.teacherB.id],
    ['student', STUDENT, () => fx.studentB1.id],
  ])(
    'narrows to the %s it is asked for, whatever the session may read',
    async (_who, viewer, id) => {
      await actAs(admin);
      const rows = await wholeList(id(), viewer);
      expect(rows.map((row) => row.title)).toEqual(['Druga klasa']);
      expect((await getLessonsBreakdown(id(), viewer, { year: YEAR })).total).toBe(1);
    }
  );

  describe('getLessonsInRange', () => {
    const START = `${YEAR + 1}-06-01T00:00:00+00:00`;
    const END = `${YEAR + 1}-07-01T00:00:00+00:00`;
    const at = (day: string, time: string) => `${YEAR + 1}-${day}T${time}+00:00`;
    let whole: string;
    let songs: string[];

    const titles = async (userId: string, viewer: LessonViewer, limit?: number) =>
      (await getLessonsInRange(userId, viewer, START, END, limit)).map((row) => row.title);

    beforeAll(async () => {
      const pair = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
      // Not in the order of their dates.
      await insert(fx.teacherA.id, fx.studentA1.id, [
        { title: 'last moment', scheduled_at: at('06-30', '23:59:59') },
        { title: 'after', scheduled_at: END },
        { title: 'first moment', scheduled_at: START },
        { title: 'before', scheduled_at: at('05-31', '23:59:59') },
        {
          title: 'deleted',
          scheduled_at: at('06-10', '10:00:00'),
          deleted_at: new Date().toISOString(),
        },
      ]);
      await insert(fx.teacherB.id, fx.studentB1.id, [
        { title: 'of teacher B', scheduled_at: at('06-20', '10:00:00') },
      ]);
      whole = await seedRow(fx.service, 'lessons', {
        ...pair,
        title: 'whole',
        notes: 'Chwyt F barre',
        status: 'COMPLETED',
        duration_minutes: 45,
        scheduled_at: at('06-15', '10:00:00'),
      });
      lessonIds.push(whole);
      songs = [await fx.seedSong('range 1'), await fx.seedSong('range 2')];
      for (const [i, status] of ['started', 'mastered'].entries()) {
        await seedRow(fx.service, 'lesson_songs', { lesson_id: whole, song_id: songs[i], status });
      }
      await updateRow(fx.service, 'profiles', fx.studentA1.id, {
        full_name: 'Emma Range',
        skill_level: 'beginner',
        avatar_color: '#c08a3e',
      });
      await updateRow(fx.service, 'profiles', fx.teacherA.id, {
        full_name: 'Sarah Range',
        avatar_color: '#2f4858',
      });
    }, 60_000);

    const OF_A = ['first moment', 'whole', 'last moment'];

    it.each([
      ['a teacher: their own', () => fx.teacherA, TEACHER, OF_A],
      ['another teacher: theirs', () => fx.teacherB, TEACHER, ['of teacher B']],
      ['a student: the ones they attend', () => fx.studentA1, STUDENT, OF_A],
      ['another student: theirs', () => fx.studentB1, STUDENT, ['of teacher B']],
      [
        "an admin: every teacher's",
        () => admin,
        ADMIN,
        ['first moment', 'whole', 'of teacher B', 'last moment'],
      ],
    ])(
      'from the start to just before the end, soonest first, to %s',
      async (_who, who, viewer, expected) => {
        await actAs(who());
        expect(await ownRows(viewer, () => titles(who().id, viewer))).toEqual(expected);
      }
    );

    it.each([
      ['teacher', TEACHER, () => fx.teacherB.id],
      ['student', STUDENT, () => fx.studentB1.id],
    ])(
      'narrows to the %s it is asked for, whatever the session may read',
      async (_who, viewer, id) => {
        await actAs(admin);
        expect(await titles(id(), viewer)).toEqual(['of teacher B']);
      }
    );

    it('stops at the limit it is given', async () => {
      await actAs(fx.teacherA);
      expect(await titles(fx.teacherA.id, TEACHER, 2)).toEqual(OF_A.slice(0, 2));
    });

    it('gives the whole lesson: both people and the stages of its songs', async () => {
      const { data: stored } = await fx.service
        .from('lessons')
        .select('lesson_teacher_number')
        .eq('id', whole)
        .single();
      await actAs(fx.teacherA);
      const rows = await getLessonsInRange(fx.teacherA.id, TEACHER, START, END);
      const row = rows.find(({ id }) => id === whole);
      // Two songs: the list does not promise their order.
      expect([...(row?.songStatuses ?? [])].sort()).toEqual(['mastered', 'started']);
      expect(row).toEqual({
        id: whole,
        lessonNumber: stored?.lesson_teacher_number,
        scheduledAt: at('06-15', '10:00:00'),
        status: 'COMPLETED',
        title: 'whole',
        notes: 'Chwyt F barre',
        durationMinutes: 45,
        teacherId: fx.teacherA.id,
        studentId: fx.studentA1.id,
        studentName: 'Emma Range',
        studentEmail: fx.studentA1.email,
        studentLevel: 'beginner',
        studentColor: '#c08a3e',
        teacherName: 'Sarah Range',
        teacherEmail: fx.teacherA.email,
        teacherColor: '#2f4858',
        songCount: 2,
        songStatuses: expect.any(Array),
      });
      expect(row?.lessonNumber).toBeGreaterThan(48);
    });
  });
});
