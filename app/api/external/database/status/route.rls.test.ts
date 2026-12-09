/**
 * /api/external/database/status on the real database: only an admin reaches
 * it, with an API key or a cookie session. Real route handler through
 * `withApiAuth`, real `api_keys` rows, real sessions (`actAs`).
 *
 * @see app/api/external/database/status/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET, POST } from './route';

type Seeded = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('/api/external/database/status — admin only', () => {
  let fx: TwoTeacherFixture;
  let admin: Seeded;
  const keys: Record<'admin' | 'teacher' | 'student', SeededApiKey> = {} as never;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = '/api/external/database/status';

  const get = async (bearer?: string) => readResponse(await GET(apiRequest(path, { bearer })));
  const post = async (bearer: string | undefined, body: unknown) =>
    readResponse(await POST(apiRequest(path, { bearer, body })));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `db-status-${token}`);
    await updateRow(fx.service, 'profiles', admin.id, { is_development: false });
    keys.admin = await seedApiKey(fx.service, admin.userId, `db-status-admin-${token}`);
    keys.teacher = await seedApiKey(fx.service, fx.teacherA.userId, `db-status-t-${token}`);
    keys.student = await seedApiKey(fx.service, fx.studentA1.userId, `db-status-s-${token}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(
      fx.service,
      Object.values(keys).map((k) => k.id)
    );
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses an anonymous caller (401)', async () => {
    actAsAnonymous();
    expect((await get()).status).toBe(401);
    expect((await post(undefined, { action: 'refresh' })).status).toBe(401);
  });

  it.each(['teacher', 'student'] as const)('refuses a %s API key (403)', async (role) => {
    actAsAnonymous();
    expect((await get(keys[role].key)).status).toBe(403);
    expect((await post(keys[role].key, { action: 'refresh' })).status).toBe(403);
  });

  it('refuses a teacher cookie session (403)', async () => {
    await actAs(fx.teacherA);
    expect((await get()).status).toBe(403);
  });

  it('answers an admin API key', async () => {
    actAsAnonymous();
    const status = await get(keys.admin.key);
    expect(status.status).toBe(200);
    expect(status.json).toHaveProperty('database');
    const refreshed = await post(keys.admin.key, { action: 'refresh' });
    expect(refreshed.status).toBe(200);
    expect(refreshed.json.message).toBe('Database connection refreshed');
    expect((await post(keys.admin.key, { action: 'nope' })).status).toBe(400);
  });
});
