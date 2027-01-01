/**
 * GET /api/admin/repertoire-stats/csv with real sessions on the real database:
 * the export of the whole library is the admin's. Both teachers, a student and
 * a visitor are refused before any song is read.
 *
 * @see app/api/admin/repertoire-stats/csv/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest } from '@/lib/testing/rls/api-request';
import { GET } from './route';

describeIfRls('/api/admin/repertoire-stats/csv — admin only', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let title: string;

  const csv = () => GET(apiRequest('/api/admin/repertoire-stats/csv?view=songs'));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `repstats-${Date.now().toString(36)}`);
    const id = await fx.seedSong('repertoire-stats-csv');
    const { data } = await fx.service.from('songs').select('title').eq('id', id).single();
    title = data?.title ?? '';
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses a visitor', async () => {
    actAsAnonymous();
    expect((await csv()).status).toBe(401);
  });

  it.each(['teacherA', 'teacherB', 'studentA1'] as const)('refuses %s', async (who) => {
    await actAs(fx[who]);

    const response = await csv();

    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain(title);
  });

  it('gives the admin the library as CSV, the fixture song included', async () => {
    await actAs(admin);

    const response = await csv();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(await response.text()).toContain(title);
  });
});
