/**
 * Students at risk in the weekly mail, on the real database.
 *
 * First the overdue homework shown beside one: every open status counts, closed
 * homework and homework not yet due do not. Each student there has so many lessons
 * and so much overdue homework that they are listed whether lessons raise or lower
 * the score. Then who is listed at all.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getWeeklyInsightsData } from './weekly-insights';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const day = (offset: number) => new Date(now + offset * DAY).toISOString();

const LESSONS = 20;
const OPEN = ['not_started', 'in_progress', 'overdue'];

const insightsOf = (fx: TwoTeacherFixture, teacher: SeededUser) =>
  getWeeklyInsightsData(fx.service, teacher.id, new Date(day(-7)), new Date(day(1)));

describeIfRls('weekly insights: overdue homework of a student at risk', () => {
  let fx: TwoTeacherFixture;

  const insert = async (table: string, rows: Record<string, unknown>[]) => {
    const { error } = await fx.service.from(table).insert(rows);
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
  };

  async function seedPair(teacher: SeededUser, student: SeededUser, perStatus: number) {
    const pair = { teacher_id: teacher.id, student_id: student.id };
    const homework = (status: string, due: number) => ({
      ...pair,
      status,
      title: `${status} ${due}`,
      due_date: day(due).slice(0, 10),
    });
    await insert(
      'lessons',
      Array.from({ length: LESSONS }, (_, index) => ({ ...pair, scheduled_at: day(-index - 1) }))
    );
    await insert('assignments', [
      ...OPEN.flatMap((status) =>
        Array.from({ length: perStatus }, (_, index) => homework(status, -index - 2))
      ),
      homework('completed', -2),
      homework('cancelled', -2),
      homework('not_started', 5),
    ]);
  }

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await seedPair(fx.teacherA, fx.studentA1, 3);
    await seedPair(fx.teacherB, fx.studentB1, 4);
  }, 60_000);

  // Lessons and homework go with the accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each([
    ['A', () => [fx.teacherA, fx.studentA1], 9],
    ['B', () => [fx.teacherB, fx.studentB1], 12],
  ])('teacher %s sees their own student with all open homework', async (_label, pair, overdue) => {
    const [teacher, student] = pair();

    const { atRiskStudents } = await insightsOf(fx, teacher);

    expect(atRiskStudents.map(({ id, overdueAssignments }) => [id, overdueAssignments])).toEqual([
      [student.id, overdue],
    ]);
  });
});

describeIfRls('weekly insights: who is at risk', () => {
  const LONG_AGO = day(-90);
  let fx: TwoTeacherFixture;
  let ofA: Awaited<ReturnType<typeof getWeeklyInsightsData>>;
  let ofB: typeof ofA;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Student A1: the only lesson was months ago, and a lot of homework is overdue.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, {
      scheduled_at: LONG_AGO,
      created_at: LONG_AGO,
    });
    const overdue = Array.from({ length: 8 }, (_, index) => ({
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `Overdue ${index}`,
      status: 'not_started',
      due_date: day(-index - 2).slice(0, 10),
    }));
    expect((await fx.service.from('assignments').insert(overdue)).error).toBeNull();
    // Student B1: a lesson every week, all homework done.
    for (const week of [1, 2, 3, 4]) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
        status: 'COMPLETED',
        scheduled_at: day(-7 * week + 1),
        created_at: day(-7 * week + 1),
      });
    }
    ofA = await insightsOf(fx, fx.teacherA);
    ofB = await insightsOf(fx, fx.teacherB);
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('is asked about one student who stays away and one who attends', () => {
    expect([ofA.overdueAssignments.length, ofA.lessonsCompleted]).toEqual([8, 0]);
    expect([ofB.overdueAssignments.length, ofB.lessonsCompleted]).toEqual([0, 1]);
  });

  // The score falls with every lesson and rises with overdue homework; it should be the
  // other way round. The correction is waiting for the owner.
  it.failing('a student with overdue homework and no recent lesson is listed', () => {
    expect(ofA.atRiskStudents.map(({ id }) => id)).toEqual([fx.studentA1.id]);
  });

  it.failing('a student who attends every week and owes nothing is not listed', () => {
    expect(ofB.atRiskStudents).toEqual([]);
  });
});
