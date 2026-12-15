/**
 * The two routes that list every profile — GET /api/profiles and
 * GET /api/admin/users — on the real database: only an admin gets the list;
 * a teacher, a student and an anonymous caller are refused before any read.
 * Real handlers, real sessions (`actAs`).
 *
 * @see app/api/profiles/route.ts
 * @see app/api/admin/users/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET as getProfiles } from './route';
import { GET as getAdminUsers } from '../admin/users/route';

type Row = { id: string };

const routes = [
  ['/api/profiles', getProfiles, (json: unknown) => json as Row[]],
  ['/api/admin/users', getAdminUsers, (json: unknown) => (json as { users: Row[] }).users],
] as const;

describeIfRls('/api/profiles and /api/admin/users — admin only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Omit<SeededUser, 'client'>;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `profiles-${Date.now().toString(36)}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // The profile cascades from its auth user.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  describe.each(routes)('GET %s', (path, handler, rowsOf) => {
    const call = async () => readResponse(await handler(apiRequest(path)));

    it('refuses an anonymous caller (401)', async () => {
      actAsAnonymous();
      expect((await call()).status).toBe(401);
    });

    it.each(['teacherA', 'studentA1'] as const)('refuses %s (403)', async (who) => {
      await actAs(fx[who]);
      expect((await call()).status).toBe(403);
    });

    it('gives an admin every profile, both teachers’ students included', async () => {
      await actAs(admin);
      const { status, json } = await call();
      expect(status).toBe(200);
      const ids = rowsOf(json).map((row) => row.id);
      expect(ids).toEqual(expect.arrayContaining([fx.studentA1.id, fx.studentB1.id]));
    });
  });
});
