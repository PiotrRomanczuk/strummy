/**
 * Streak and milestones: what a student has achieved by practising, on their
 * own dashboard and on the teacher's card. Both have to count everything the
 * student logged, also without a song and also long ago. The card's next
 * lesson is one that will take place.
 */
import '@/tests/helpers/no-log-persist';

import { loadStudentHome } from '@/components/dashboard/student/student-home.data';
import { practiceStreak } from '@/components/users/student-detail/practice/student-detail-stats.helpers';
import {
  getStudentNextLesson,
  getStudentPracticeHistory,
} from '@/lib/services/student-health-queries';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from './index';

const DAY = 86_400_000;
const now = new Date();

describeIfRls('streak and milestones from practice', () => {
  let fx: TwoTeacherFixture;
  let eager: Awaited<ReturnType<typeof createRlsUser>>;

  /** Sessions without a song, `daysAgo` each, straight into the log. */
  const practise = async (studentId: string, daysAgo: number[], minutes: number) => {
    const { error } = await fx.service.from('practice_sessions').insert(
      daysAgo.map((days) => ({
        student_id: studentId,
        duration_minutes: minutes,
        created_at: new Date(now.getTime() - days * DAY).toISOString(),
      }))
    );
    if (error) throw new Error(`seed sessions: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    eager = await createRlsUser(fx.service, 'student', `eager-${now.getTime().toString(36)}`);
  }, 60_000);

  // Sessions go with the students.
  afterAll(async () => {
    if (eager) await fx.service.auth.admin.deleteUser(eager.userId);
    await fx?.cleanup();
  });

  it('milestones count practice without a song and of months ago', async () => {
    await practise(fx.studentB1.id, [130, 131], 300); // 10 hours
    await actAs(fx.studentB1);
    const { achievements } = await loadStudentHome(fx.studentB1.id, now);
    const unlocked = achievements.featured.filter((a) => a.isUnlocked).map((a) => a.key);
    expect(unlocked).toEqual(['firstSession', 'tenHours']);
    expect(achievements.unlocked).toBe(2);
  });

  it("the teacher's card shows a streak longer than two weeks", async () => {
    await practise(
      fx.studentA1.id,
      Array.from({ length: 20 }, (_, i) => i),
      10
    );
    await actAs(fx.teacherA);
    expect(practiceStreak(await getStudentPracticeHistory(fx.studentA1.id), now)).toBe(20);
  });

  it("a cancelled lesson is not the next lesson on the teacher's card", async () => {
    const lesson = (inHours: number, status: string) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS next lesson',
        scheduled_at: new Date(now.getTime() + inHours * 3_600_000).toISOString(),
        status,
      });
    await lesson(1, 'CANCELLED');
    const expected = await lesson(2, 'SCHEDULED');
    await actAs(fx.teacherA);
    // Asked now, not at `now`: the fixture's own lesson started a moment after that.
    expect((await getStudentNextLesson(fx.studentA1.id, new Date()))?.id).toBe(expected);
  });

  it('with more sessions than the API returns at once, today is not the one left out', async () => {
    await practise(eager.id, Array<number>(1000).fill(100), 1);
    await practise(eager.id, [0], 25);
    await actAs(eager);
    const home = await loadStudentHome(eager.id, now);
    expect({ today: home.minutesToday, streak: home.streak }).toEqual({ today: 25, streak: 1 });
  });
});
