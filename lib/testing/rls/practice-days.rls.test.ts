/**
 * Which day a practice session counts for. The student's dashboard says it in
 * four places (today's minutes, the ticks of today's set, the streak, homework
 * "n/7 days") and the assignment page in seven bars; all of them have to mean
 * the day on the student's clock. Read as the signed-in student through the
 * functions the pages call, at fixed moments around midnight and a clock change.
 */
import '@/tests/helpers/no-log-persist';

import { loadStudentHome } from '@/components/dashboard/student/student-home.data';
import { getPracticeWeek } from '@/lib/services/assignment-detail-queries';
import { getLessonHomework } from '@/lib/services/student-home-queries';

import { actAs, describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from './index';

describeIfRls('the day a practice session counts for', () => {
  let fx: TwoTeacherFixture;

  const practise = (songId: string, createdAt: string, minutes = 25) =>
    seedRow(fx.service, 'practice_sessions', {
      student_id: fx.studentA1.id,
      song_id: songId,
      duration_minutes: minutes,
      created_at: createdAt,
    });

  /** An open assignment on a new song: a piece of "today's practice". */
  const assignSong = async (label: string, over: Record<string, unknown> = {}) => {
    const songId = await fx.seedSong(label);
    const assignmentId = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      song_id: songId,
      title: `RLS ${label}`,
      ...over,
    });
    return { songId, assignmentId };
  };

  /** What the dashboard says about the piece and about today. */
  const homeAt = async (now: string, assignmentId: string) => {
    const home = await loadStudentHome(fx.studentA1.id, new Date(now));
    const piece = home.practiceSet.find((item) => item.assignmentId === assignmentId);
    return { minutes: home.minutesToday, isTicked: piece?.isDoneToday, streak: home.streak };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await actAs(fx.studentA1);
  }, 60_000);

  // Everything hangs off the accounts; songs are deleted by the fixture.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('practice at 00:30 is practice of the new day, in the minutes and in the tick', async () => {
    const { songId, assignmentId } = await assignSong('after midnight');
    await practise(songId, '2031-01-14T23:30:00Z'); // 00:30 on the 15th
    expect(await homeAt('2031-01-15T09:00:00Z', assignmentId)).toEqual({
      minutes: 25,
      isTicked: true,
      streak: 1,
    });
  });

  it('at midnight the day starts again; the streak of yesterday still stands', async () => {
    const { songId, assignmentId } = await assignSong('before midnight');
    await practise(songId, '2031-02-11T19:00:00Z', 45); // 20:00 on the 11th
    expect(await homeAt('2031-02-11T22:45:00Z', assignmentId)).toEqual({
      minutes: 45,
      isTicked: true,
      streak: 1,
    });
    expect(await homeAt('2031-02-11T23:15:00Z', assignmentId)).toEqual({
      minutes: 0,
      isTicked: false,
      streak: 1,
    });
  });

  it('homework never counts more than 7 of the last 7 days', async () => {
    const lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS practice days',
      scheduled_at: '2031-03-01T16:00:00Z',
      status: 'COMPLETED',
    });
    const { songId } = await assignSong('homework', { lesson_id: lessonId });
    const daysAt = async (now: string) =>
      (await getLessonHomework(fx.studentA1.id, lessonId, new Date(now)))[0].daysPracticed;

    await practise(songId, '2031-03-05T17:00:00Z');
    expect(await daysAt('2031-03-11T17:30:00Z')).toBe(1); // the seventh day
    expect(await daysAt('2031-03-12T11:00:00Z')).toBe(0);

    for (let day = 6; day <= 12; day++) {
      await practise(songId, `2031-03-${String(day).padStart(2, '0')}T08:00:00Z`);
    }
    expect(await daysAt('2031-03-12T11:00:00Z')).toBe(7);
  });

  it('the bars of an assignment keep night sessions on their day, also after a clock change', async () => {
    const { songId } = await assignSong('clock change');
    await practise(songId, '2030-10-27T22:15:00Z', 20); // Sunday 23:15, the 25-hour day
    await practise(songId, '2030-10-28T23:30:00Z', 5); // Tuesday 00:30
    await practise(songId, '2030-10-29T22:15:00Z', 35); // Tuesday 23:15

    const week = await getPracticeWeek(fx.studentA1.id, songId, new Date('2030-10-29T22:45:00Z'));
    expect(week.map((day) => day.minutes)).toEqual([0, 0, 0, 0, 20, 0, 40]);
    expect(week.at(-1)?.label).toBe('Tu');
  });
});
