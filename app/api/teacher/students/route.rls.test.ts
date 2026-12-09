/**
 * GET /api/teacher/students on the real database: the gate and the scope.
 * Each teacher gets their own students and nobody else's; a student and an
 * anonymous caller are refused. Real handler, real sessions (`actAs`).
 *
 * @see app/api/teacher/students/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type StudentList = { students?: { id: string }[]; error?: string };

describeIfRls('/api/teacher/students — own students only, on the real database', () => {
  let fx: TwoTeacherFixture;

  const list = async () => {
    const response = await GET(apiRequest('/api/teacher/students'));
    const { status, json } = await readResponse<StudentList>(response);
    return { status, ids: (json.students ?? []).map((student) => student.id) };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (fx) await fx.cleanup();
  });

  it('refuses an anonymous caller (401)', async () => {
    actAsAnonymous();
    expect((await list()).status).toBe(401);
  });

  it('refuses a student (403)', async () => {
    await actAs(fx.studentA1);
    expect((await list()).status).toBe(403);
  });

  it("teacher A gets their student and not teacher B's", async () => {
    await actAs(fx.teacherA);
    expect(await list()).toEqual({ status: 200, ids: [fx.studentA1.id] });
  });

  it("teacher B gets their student and not teacher A's", async () => {
    await actAs(fx.teacherB);
    expect(await list()).toEqual({ status: 200, ids: [fx.studentB1.id] });
  });
});
