/**
 * The student dashboard action on the real database. The caller is a teacher
 * who also takes lessons: the database lets them read their own students' rows
 * too, so only the action's filters keep those out of their dashboard.
 *
 * @see app/actions/student/dashboard.ts, app/actions/student/dashboard.repertoire.ts
 */
import '@/tests/helpers/no-log-persist';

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
import { getStudentDashboardData } from './dashboard';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

describeIfRls('getStudentDashboardData', () => {
  let fx: TwoTeacherFixture;
  let newcomer: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  /** The profile the dashboard is for, and their own student. */
  let me: string;
  let myStudent: string;
  let today: string;
  let next: string;
  const nextAt = at(9);
  let practised: string;
  let second: string;

  const addLesson = (studentId: string, teacherId: string, title: string, when: string) =>
    seedRow(fx.service, 'lessons', {
      student_id: studentId,
      teacher_id: teacherId,
      title,
      scheduled_at: when,
      notes: `Notes: ${title}`,
    });
  const addHomework = (studentId: string, teacherId: string, title: string, rest: object) =>
    seedRow(fx.service, 'assignments', {
      student_id: studentId,
      teacher_id: teacherId,
      title,
      ...rest,
    });
  /** A lesson's song may already have put the row there. */
  const setRepertoire = async (studentId: string, songId: string, values: object) => {
    const { error } = await fx.service
      .from('student_repertoire')
      .upsert(
        { student_id: studentId, song_id: songId, ...values },
        { onConflict: 'student_id,song_id' }
      );
    if (error) throw new Error(`seed repertoire failed: ${error.message}`);
  };
  const practise = (studentId: string, songId: string, minutes: number) =>
    seedRow(fx.service, 'practice_sessions', {
      student_id: studentId,
      song_id: songId,
      duration_minutes: minutes,
      created_at: at(0),
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    me = fx.teacherA.id;
    myStudent = fx.studentA1.id;
    await updateRow(fx.service, 'profiles', me, { is_student: true, full_name: 'RLS Me' });
    newcomer = await createRlsUser(fx.service, 'student', `dash-new-${Date.now().toString(36)}`, {
      full_name: null,
    });

    await addLesson(me, fx.teacherB.id, 'Mine, older', at(-20));
    today = await addLesson(me, fx.teacherB.id, 'Mine, today', at(0));
    next = await addLesson(me, fx.teacherB.id, 'Mine, next', nextAt);
    await addLesson(me, fx.teacherB.id, 'Mine, later', at(16));
    // My student's lessons are nearer to now on both sides.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { scheduled_at: at(0) });
    await addLesson(myStudent, me, 'My student, next', at(8));

    await addHomework(me, fx.teacherB.id, 'Due second', { due_date: at(3) });
    await addHomework(me, fx.teacherB.id, 'Due first', { due_date: at(2), status: 'in_progress' });
    await addHomework(me, fx.teacherB.id, 'Done', { due_date: at(1), status: 'completed' });
    await addHomework(myStudent, me, 'My student', { due_date: at(1) });

    practised = await fx.seedSong('practised');
    second = await fx.seedSong('second');
    const paused = await fx.seedSong('paused');
    const deleted = await fx.seedSong('deleted');
    const theirs = await fx.seedSong('theirs');
    await updateRow(fx.service, 'songs', practised, { author: 'RLS Oasis' });
    for (const [lesson_id, song_id] of [
      [today, practised],
      [today, second],
      [today, deleted],
      [fx.lessonA.id, theirs],
    ]) {
      await seedRow(fx.service, 'lesson_songs', { lesson_id, song_id });
    }
    await updateRow(fx.service, 'songs', deleted, { deleted_at: at(0) });

    await setRepertoire(me, practised, {
      current_status: 'started',
      priority: 'high',
      self_rating: 4,
    });
    await setRepertoire(me, second, { priority: 'low', total_practice_minutes: 50 });
    await setRepertoire(me, paused, { is_active: false, total_practice_minutes: 600 });
    await setRepertoire(me, deleted, { is_active: false });
    await practise(me, practised, 30);
    await practise(me, practised, 15);
    await practise(myStudent, theirs, 200);
    await setRepertoire(myStudent, theirs, { last_practiced_at: at(-1) });
  }, 90_000);

  afterAll(async () => {
    await cleanUpAll(fx, [newcomer]);
  }, 60_000);

  it('shows the own name, nearest lessons and open homework, none of their student', async () => {
    await actAs(fx.teacherA);
    const result = await getStudentDashboardData();

    expect(result.studentName).toBe('RLS Me');
    const scheduled_at = expect.any(String);
    expect(result.nextLesson).toEqual({ id: next, title: 'Mine, next', scheduled_at });
    expect(Date.parse(result.nextLesson!.scheduled_at)).toBe(Date.parse(nextAt));
    expect(result.lastLesson).toEqual({
      id: today,
      title: 'Mine, today',
      scheduled_at,
      notes: 'Notes: Mine, today',
    });
    expect(result.assignments.map((a) => a.title)).toEqual(['Due first', 'Due second']);
    expect(result.stats).toMatchObject({ completedLessons: 2, activeAssignments: 2 });
  });

  it('lists the songs of the own lessons, without a deleted one', async () => {
    await actAs(fx.teacherA);
    const { recentSongs, allSongs } = await getStudentDashboardData();

    const ids = (songs: { id: string }[]) => songs.map((song) => song.id).sort();
    expect(ids(recentSongs)).toEqual([practised, second].sort());
    expect(recentSongs.find((song) => song.id === practised)).toEqual({
      id: practised,
      title: expect.stringContaining('practised'),
      artist: 'RLS Oasis',
      last_played: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(
      Object.fromEntries(allSongs.map((song) => [song.id, [song.title, song.artist]]))
    ).toEqual({
      [practised]: [expect.stringContaining('practised'), 'RLS Oasis'],
      [second]: [expect.stringContaining('second'), 'Unknown Artist'],
    });
  });

  it('lists the own active repertoire and rounds its practice time to hours', async () => {
    await actAs(fx.teacherA);
    const { repertoire, stats } = await getStudentDashboardData();

    expect(repertoire).toEqual([
      {
        id: expect.any(String),
        song_id: practised,
        song_title: expect.stringContaining('practised'),
        song_author: 'RLS Oasis',
        current_status: 'started',
        priority: 'high',
        last_practiced_at: expect.any(String),
        total_practice_minutes: 45,
        self_rating: 4,
      },
      expect.objectContaining({ song_id: second, song_author: null, total_practice_minutes: 50 }),
    ]);
    // 95 minutes.
    expect(stats).toMatchObject({ totalSongs: 2, practiceHours: 2 });
  });

  it("puts only the own lesson and practice of today on this week's chart and streak", async () => {
    await actAs(fx.teacherA);
    const { realChartData, practiceStreakDays } = await getStudentDashboardData();

    expect(realChartData).toHaveLength(7);
    expect(realChartData.filter((day) => day.lessons > 0 || day.practiceMinutes > 0)).toEqual([
      { day: expect.any(String), lessons: 1, practiceMinutes: 45 },
    ]);
    expect(practiceStreakDays).toBe(1);
  });

  // The priority is sorted as text, which puts low before normal.
  it.failing('lists a normal priority song before a low one', async () => {
    const normal = await fx.seedSong('normal');
    await setRepertoire(me, normal, { priority: 'normal' });
    await actAs(fx.teacherA);
    const { repertoire } = await getStudentDashboardData();
    expect(repertoire.map((row) => row.song_id)).toEqual([practised, normal, second]);
  });

  it('gives a student with nothing yet empty lists and zeros', async () => {
    await actAs(newcomer!);
    const { realChartData, ...rest } = await getStudentDashboardData();

    expect(rest).toEqual({
      studentName: null,
      nextLesson: null,
      lastLesson: null,
      assignments: [],
      repertoire: [],
      recentSongs: [],
      allSongs: [],
      stats: { totalSongs: 0, completedLessons: 0, activeAssignments: 0, practiceHours: 0 },
      practiceStreakDays: 0,
    });
    expect(realChartData.every((day) => day.lessons === 0 && day.practiceMinutes === 0)).toBe(true);
  });

  it('refuses a signed-out visitor', async () => {
    actAsAnonymous();
    await expect(getStudentDashboardData()).rejects.toThrow('User not authenticated');
  });
});
