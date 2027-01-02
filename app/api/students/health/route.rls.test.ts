/**
 * GET /api/students/health on the real database, with real sessions: who gets a list, whose
 * students are on it, how the score follows from their lessons and homework, and the order.
 *
 * @see app/api/students/health/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { readResponse } from '@/lib/testing/rls/api-request';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { GET, type StudentHealth } from './route';

type Account = Awaited<ReturnType<typeof createRlsUser>>;
type Pair = { teacher_id: string; student_id: string };

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

describeIfRls('GET /api/students/health on the real database', () => {
  let fx: TwoTeacherFixture;
  /** Teacher A's second student: one lesson, sixty days ago. */
  let studentA2: Account;
  let admin: Account;
  const extraAccounts: string[] = [];
  const longAgo = daysAgo(60);

  const account = async (role: 'admin' | 'student', label: string) => {
    const user = await createRlsUser(fx.service, role, `health-${label}`);
    extraAccounts.push(user.userId);
    return user;
  };
  /** A lesson of teacher A, planned for and written down at the same moment. */
  const lesson = (student_id: string, at: string) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id,
      title: 'RLS health lesson',
      scheduled_at: at,
      created_at: at,
    });
  const homework = (pair: Pair, status: string, due_date: string | null = null) =>
    seedRow(fx.service, 'assignments', {
      teacher_id: pair.teacher_id,
      student_id: pair.student_id,
      title: 'RLS health homework',
      status,
      due_date,
    });
  const read = async () => readResponse<StudentHealth[]>(await GET());
  const scoreOf = async (studentId: string) =>
    (await read()).json.find((student) => student.id === studentId)?.healthScore;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    studentA2 = await account('student', 'a2');
    admin = await account('admin', 'admin');
    await lesson(studentA2.id, longAgo);
  }, 60_000);

  // Lessons, homework and links go with the accounts.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    for (const userId of extraAccounts) {
      const { error } = await fx.service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`account cleanup failed: ${failures.join('; ')}`);
  });

  it('refuses a visitor (401) and a student (403)', async () => {
    actAsAnonymous();
    expect(await read()).toEqual({ status: 401, json: { error: 'Unauthorized' } });
    await actAs(fx.studentA1);
    expect(await read()).toEqual({ status: 403, json: { error: 'Forbidden' } });
  });

  it('lets an admin in: one who teaches nobody gets an empty list', async () => {
    await actAs(admin);
    expect(await read()).toEqual({ status: 200, json: [] });
  });

  it("gives each teacher their own students and nobody else's", async () => {
    await actAs(fx.teacherB);
    expect((await read()).json.map((student) => student.id)).toEqual([fx.studentB1.id]);

    await actAs(fx.teacherA);
    const { status, json } = await read();
    expect(status).toBe(200);
    expect(json.map((student) => student.id).sort()).toEqual(
      [fx.studentA1.id, studentA2.id].sort()
    );
  });

  it('scores a student by their lessons, and the worst one comes first', async () => {
    await actAs(fx.teacherA);
    const before = (await read()).json;
    expect(before).toMatchObject([
      {
        id: studentA2.id,
        name: 'RLS student health-a2',
        email: studentA2.email,
        healthScore: 11,
        healthStatus: 'critical',
        lessonsThisMonth: 0,
        recommendedAction: 'No lesson in 45+ days. Contact immediately to prevent churn.',
      },
      { id: fx.studentA1.id, healthScore: 62, healthStatus: 'good', lessonsThisMonth: 1 },
    ]);
    expect(Date.parse(String(before[0].lastLesson))).toBe(Date.parse(longAgo));

    // The other way round: the order comes from the score, not from the database.
    for (const days of [1, 2, 3, 4]) await lesson(studentA2.id, daysAgo(days));
    const after = (await read()).json;
    expect(after.map((student) => student.id)).toEqual([fx.studentA1.id, studentA2.id]);
    expect(after[1]).toMatchObject({ healthStatus: 'excellent', lessonsThisMonth: 4 });
  });

  it('unfinished homework lowers the score, finished homework raises it', async () => {
    await actAs(fx.teacherB);
    const before = (await scoreOf(fx.studentB1.id)) as number;

    const open = await homework(fx.lessonB, 'in_progress');
    expect(await scoreOf(fx.studentB1.id)).toBe(before - 10);
    await fx.service.from('assignments').delete().eq('id', open);
    await homework(fx.lessonB, 'completed');
    expect(await scoreOf(fx.studentB1.id)).toBe(before + 10);
  });

  // Known fault: the route counts the status "pending", which no homework can have.
  it.failing('counts the homework that is past its due date', async () => {
    await homework(fx.lessonA, 'in_progress', daysAgo(3));
    await homework(fx.lessonA, 'in_progress', daysAgo(-3));
    await homework(fx.lessonA, 'completed', daysAgo(3));
    await actAs(fx.teacherA);
    const student = (await read()).json.find(({ id }) => id === fx.studentA1.id);
    expect(student?.overdueAssignments).toBe(1);
  });

  // Known fault: a failed read is answered as "no students".
  it.failing('answers 500 when the students cannot be read', async () => {
    await actAs(fx.teacherA);
    expect((await withFailingRequest({ table: 'teacher_students' }, read)).status).toBe(500);
  });
});
