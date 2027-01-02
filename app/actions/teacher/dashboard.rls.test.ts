/**
 * The teacher dashboard action on the real database, with two teachers. A
 * profile has another id than its sign-in account, so a list keyed by the
 * account id comes back empty here. The level thresholds are unit-tested in
 * __tests__/dashboard.helpers.test.ts.
 *
 * @see app/actions/teacher/dashboard.ts
 */
import '@/tests/helpers/no-log-persist';

import { linkStudentToTeacher } from '@/lib/services/teacher-students';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { getTeacherDashboardData } from './dashboard';

const AVATAR = 'https://example.com/avatar.png';
const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

describeIfRls('getTeacherDashboardData', () => {
  let fx: TwoTeacherFixture;
  let nameless: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let songA: string;
  let hardSongA: string;

  const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { avatar_url: AVATAR });
    nameless = await createRlsUser(fx.service, 'student', `dash-${Date.now().toString(36)}`, {
      full_name: null,
    });
    admin = await createRlsUser(fx.service, 'admin', `dash-${Date.now().toString(36)}`);
    const link = await linkStudentToTeacher(fx.service, fx.teacherA.id, nameless.id);
    if (link.error) throw new Error(link.error);

    // With the fixture's lesson of today: five held, one to come.
    for (const days of [-20, -21, -22, -23, 10]) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS dashboard',
        scheduled_at: at(days),
      });
    }
    songA = await fx.seedSong('of A');
    await updateRow(fx.service, 'songs', songA, { author: 'RLS Oasis', level: 'beginner' });
    hardSongA = await fx.seedSong('hard of A');
    await updateRow(fx.service, 'songs', hardSongA, { author: 'RLS Oasis', level: 'advanced' });
    const songB = await fx.seedSong('of B', fx.teacherB.id);
    for (const [lesson_id, song_id] of [
      [fx.lessonA.id, songA],
      [fx.lessonA.id, hardSongA],
      [fx.lessonB.id, songB],
    ]) {
      await seedRow(fx.service, 'lesson_songs', { lesson_id, song_id });
    }
    for (const [teacher_id, student_id] of [
      [fx.teacherA.id, fx.studentA1.id],
      [fx.teacherB.id, fx.studentB1.id],
    ]) {
      await seedRow(fx.service, 'assignments', {
        teacher_id,
        student_id,
        title: 'RLS homework',
        due_date: at(3),
      });
    }
  }, 90_000);

  afterAll(async () => {
    await cleanUpAll(fx, [nameless, admin]);
  }, 60_000);

  it('lists the own students with their lesson count, level and nearest lessons', async () => {
    expect(fx.teacherA.id).not.toBe(fx.teacherA.userId);
    await actAs(fx.teacherA);
    const { students, stats } = await getTeacherDashboardData();

    expect(ids(students)).toEqual([fx.studentA1.id, nameless!.id].sort());
    const known = students.find((s) => s.id === fx.studentA1.id)!;
    expect(known).toMatchObject({
      name: expect.stringContaining('RLS student'),
      lessonsCompleted: 5,
      level: 'Intermediate',
      // A song of a lesson joins the student's repertoire.
      repertoireCount: 2,
      avatar: AVATAR,
    });
    // The fixture's lesson is today's, the next one is ten days away.
    expect(Date.now() - Date.parse(known.lastLessonAt!)).toBeLessThan(86_400_000);
    expect(known.nextLesson).toBe(new Date(known.nextLessonAt!).toLocaleDateString());
    expect(Date.parse(known.nextLessonAt!)).toBeGreaterThan(Date.now() + 9 * 86_400_000);
    expect(students.find((s) => s.id === nameless!.id)).toMatchObject({
      name: 'Unknown',
      lessonsCompleted: 0,
      level: 'Beginner',
      repertoireCount: 0,
      lastLessonAt: null,
      nextLesson: 'No upcoming lessons',
    });
    expect(stats.totalStudents).toBe(2);
  });

  it('puts only the own lesson of today on the agenda and on its weekday of the chart', async () => {
    // Again, in case midnight passed since the lesson was made.
    const today = new Date();
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { scheduled_at: today.toISOString() });
    await actAs(fx.teacherA);
    const { agenda, chartData, stats } = await getTeacherDashboardData();

    expect(ids(agenda)).toEqual([fx.lessonA.id]);
    expect(stats.lessonsThisWeek).toBe(1);
    expect(chartData).toHaveLength(7);
    expect(chartData.filter((day) => day.lessons > 0)).toEqual([
      {
        name: today.toLocaleDateString('en-US', { weekday: 'short' }),
        lessons: 1,
        assignmentsCreated: 0,
      },
    ]);
  });

  it('lists the own songs, newest first, and counts the whole catalogue', async () => {
    await actAs(fx.teacherA);
    const { songs, stats } = await getTeacherDashboardData();

    const artist = 'RLS Oasis';
    expect(songs).toEqual([
      expect.objectContaining({
        id: hardSongA,
        title: expect.stringContaining('hard of A'),
        artist,
        difficulty: 'Hard',
      }),
      expect.objectContaining({
        id: songA,
        title: expect.stringContaining('of A'),
        artist,
        difficulty: 'Easy',
      }),
    ]);
    // The catalogue is shared, so its size is not known here, but it holds B's song too.
    expect(stats.songsInLibrary).toBeGreaterThan(songs.length);
  });

  // The query names a status the database does not have, so it fails and counts as 0.
  it.failing('counts the open homework of the own students', async () => {
    await actAs(fx.teacherA);
    expect((await getTeacherDashboardData()).stats.pendingAssignments).toBe(1);
  });

  // The query does not say which of two people it wants (student or teacher), so it fails.
  it.failing('lists the homework of the own students with their name', async () => {
    await actAs(fx.teacherA);
    expect((await getTeacherDashboardData()).assignments).toEqual([
      expect.objectContaining({ studentName: expect.stringContaining('RLS student') }),
    ]);
  });

  it("shows an admin who teaches their own students and songs, not another teacher's", async () => {
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
    await actAs(fx.teacherA);
    const { students, songs } = await getTeacherDashboardData();
    expect(ids(students)).toEqual([fx.studentA1.id, nameless!.id].sort());
    expect(ids(songs)).toEqual([songA, hardSongA].sort());
  });

  it('lets in an admin who does not teach, with no students or songs of their own', async () => {
    await actAs(admin!);
    const { students, songs, stats } = await getTeacherDashboardData();
    expect(students).toEqual([]);
    expect(songs).toEqual([]);
    expect(stats.songsInLibrary).toBeGreaterThan(0);
  });

  it.each([
    ['a student', () => actAs(fx.studentA1)],
    ['a signed-out visitor', async () => actAsAnonymous()],
  ])('refuses %s', async (_who, signIn) => {
    await signIn();
    await expect(getTeacherDashboardData()).rejects.toThrow('Unauthorized');
  });
});
