/**
 * Who may read a teacher's numbers, decided by the account's role flags, with real
 * sessions on the dev stack.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

describeIfRls('/api/teachers/performance access', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  const statusFor = async (user: SeededUser, teacherId?: string) => {
    await actAs(user);
    const query = teacherId ? `?teacherId=${teacherId}` : '';
    const { status } = await readResponse(
      await GET(apiRequest(`/api/teachers/performance${query}`))
    );
    return status;
  };

  it('lets a teacher through to their own numbers', async () => {
    // Past the gate: what the read itself answers is another matter.
    expect([401, 403, 404]).not.toContain(await statusFor(fx.teacherA));
  });

  it("refuses another teacher's numbers", async () => {
    expect(await statusFor(fx.teacherA, fx.teacherB.id)).toBe(403);
  });

  it('refuses a student and a visitor', async () => {
    expect(await statusFor(fx.studentA1)).toBe(403);
    actAsAnonymous();
    expect((await GET(apiRequest('/api/teachers/performance'))).status).toBe(401);
  });
});
