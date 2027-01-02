/**
 * Who may read a teacher's numbers, decided by the account's role flags, with real
 * sessions on the dev stack.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type Account = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('/api/teachers/performance access', () => {
  let fx: TwoTeacherFixture;
  let admin: Account | undefined;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `performance-${Date.now().toString(36)}`);
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  const ask = async (user: Account, teacherId?: string) => {
    await actAs(user);
    const query = teacherId ? `?teacherId=${teacherId}` : '';
    return readResponse<{ error?: string; metrics?: { teacher_id: string } }>(
      await GET(apiRequest(`/api/teachers/performance${query}`))
    );
  };
  const askAsAdmin = () => {
    if (!admin) throw new Error('no admin');
    return ask(admin, fx.teacherB.id);
  };
  /** Past the role check: the numbers (no error), or the failure of reading them. */
  const LET_THROUGH = [undefined, 'Failed to fetch performance metrics'];

  it('lets a teacher through to their own numbers', async () => {
    expect(LET_THROUGH).toContain((await ask(fx.teacherA)).json.error);
  });

  it("lets an admin through to any teacher's numbers", async () => {
    expect(LET_THROUGH).toContain((await askAsAdmin()).json.error);
  });

  // No migration creates mv_teacher_performance, the view the route reads, so it answers 500.
  it.failing('answers with the numbers of the teacher asked for', async () => {
    const { status, json } = await askAsAdmin();
    expect(status).toBe(200);
    expect(json.metrics?.teacher_id).toBe(fx.teacherB.id);
  });

  it("refuses another teacher's numbers", async () => {
    expect((await ask(fx.teacherA, fx.teacherB.id)).status).toBe(403);
  });

  it('refuses a student and a visitor', async () => {
    expect((await ask(fx.studentA1)).status).toBe(403);
    actAsAnonymous();
    expect((await GET(apiRequest('/api/teachers/performance'))).status).toBe(401);
  });
});
