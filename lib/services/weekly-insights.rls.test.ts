/**
 * What one teacher's weekly mail is made of, on the real database. The job reads
 * with the admin client, so RLS does not keep the teachers apart: the service has
 * to. Both teachers have the same kinds of rows, and each gets exactly their own.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getWeeklyInsightsData } from './weekly-insights';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const START = new Date(now - 7 * DAY);
const END = new Date(now + DAY);
const IN_RANGE = new Date(now - 2 * DAY).toISOString();
const BEFORE_RANGE = new Date(now - 20 * DAY).toISOString();

const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);

describeIfRls('weekly insights of one teacher', () => {
  let fx: TwoTeacherFixture;
  let newcomer: Awaited<ReturnType<typeof createRlsUser>>;
  const songTitles = new Map<string, string>();

  const insights = (teacher: { id: string }) =>
    getWeeklyInsightsData(fx.service, teacher.id, START, END);

  /** Lessons, homework and songs of one pair; what does not count is there as well. */
  async function seedWeek(teacher: SeededUser, student: SeededUser, label: string) {
    const pair = { teacher_id: teacher.id, student_id: student.id };
    const lessons = [
      ['COMPLETED', IN_RANGE],
      ['CANCELLED', IN_RANGE],
      ['COMPLETED', BEFORE_RANGE],
      ['CANCELLED', BEFORE_RANGE],
    ];
    for (const [status, scheduled_at] of lessons) {
      await seedRow(fx.service, 'lessons', { ...pair, status, scheduled_at });
    }

    const homework: [string, string, number][] = [
      ['untouched', 'not_started', now - 5 * DAY],
      ['started', 'in_progress', now - 4 * DAY],
      ['marked overdue', 'overdue', now - 3 * DAY],
      ['done', 'completed', now - 3 * DAY],
      ['not due yet', 'not_started', now + 5 * DAY],
    ];
    for (const [title, status, due] of homework) {
      const row = { ...pair, title: `${label} ${title}`, status, due_date: dateOf(due) };
      await seedRow(fx.service, 'assignments', row);
    }

    const songs: [string, string, string | null][] = [
      ['mastered', 'mastered', IN_RANGE],
      ['mastered-before', 'mastered', BEFORE_RANGE],
      ['learning', 'started', null],
    ];
    for (const [song, current_status, mastered_at] of songs) {
      const songId = await fx.seedSong(`${label}-${song}`);
      const row = { student_id: student.id, song_id: songId, current_status, mastered_at };
      await seedRow(fx.service, 'student_repertoire', row);
      const { data } = await fx.service.from('songs').select('title').eq('id', songId).single();
      songTitles.set(`${label}-${song}`, data!.title);
    }
  }

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    newcomer = await createRlsUser(fx.service, 'teacher', `newcomer-${now.toString(36)}`);
    await seedWeek(fx.teacherA, fx.studentA1, 'A');
    await seedWeek(fx.teacherB, fx.studentB1, 'B');
    // Student A1 also gets homework from teacher B: it is B's, not A's.
    await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
      title: 'B for a shared student',
      due_date: dateOf(now - 2 * DAY),
    });
  }, 60_000);

  // Lessons, homework and repertoire go with the accounts.
  afterAll(async () => {
    const removed = newcomer && (await fx.service.auth.admin.deleteUser(newcomer.userId));
    await fx?.cleanup();
    if (removed?.error) throw new Error(`cleanup failed: ${removed.error.message}`);
  });

  it.each([
    ['A', () => [fx.teacherA, fx.studentA1], []],
    ['B', () => [fx.teacherB, fx.studentB1], ['B for a shared student']],
  ])('teacher %s gets their own week and nothing else', async (label, pair, sharedHomework) => {
    const [teacher, student] = pair();

    const data = await insights(teacher);

    expect(data).toMatchObject({
      teacherId: teacher.id,
      teacherEmail: teacher.email,
      lessonsCompleted: 1,
      lessonsCancelled: 1,
    });
    expect(data.newStudents.map((person) => person.id)).toEqual([student.id]);
    expect(data.songsMastered.map((song) => song.songTitle)).toEqual([
      songTitles.get(`${label}-mastered`),
    ]);
    // Oldest first.
    expect(data.overdueAssignments.map((row) => row.assignmentTitle)).toEqual([
      `${label} untouched`,
      `${label} started`,
      `${label} marked overdue`,
      ...sharedHomework,
    ]);
  });

  it('a teacher without students gets empty lists, not the rows of others', async () => {
    expect(await insights(newcomer)).toMatchObject({
      teacherId: newcomer.id,
      lessonsCompleted: 0,
      lessonsCancelled: 0,
      newStudents: [],
      songsMastered: [],
      atRiskStudents: [],
      overdueAssignments: [],
    });
  });
});
