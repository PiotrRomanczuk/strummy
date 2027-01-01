/**
 * The overdue homework shown beside a student at risk, on the real database: every
 * open status counts, closed homework and homework not yet due do not.
 *
 * Who is at risk is not checked here. Each student has so many lessons and so much
 * overdue homework that they are listed whether lessons raise or lower the score.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getWeeklyInsightsData } from './weekly-insights';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const day = (offset: number) => new Date(now + offset * DAY).toISOString();

const LESSONS = 20;
const OPEN = ['not_started', 'in_progress', 'overdue'];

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

    const { atRiskStudents } = await getWeeklyInsightsData(
      fx.service,
      teacher.id,
      new Date(day(-7)),
      new Date(day(1))
    );

    expect(atRiskStudents.map(({ id, overdueAssignments }) => [id, overdueAssignments])).toEqual([
      [student.id, overdue],
    ]);
  });
});
