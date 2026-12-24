/**
 * GET /api/song/stats/engagement on the real database: a teacher's numbers
 * count their own students only; the admin's count everyone.
 *
 * @see app/api/song/stats/engagement/route.ts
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
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type Stats = { summary: { totalStudentsLearning: number } };

describeIfRls('/api/song/stats/engagement — whose students are counted', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  const stats = async () =>
    readResponse<Stats>(await GET(apiRequest('/api/song/stats/engagement')));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `stats-${Date.now().toString(36)}`);
    const song = await fx.seedSong('engagement');
    const { error } = await fx.service.from('student_repertoire').insert([
      { student_id: fx.studentA1.id, song_id: song, assigned_by: fx.teacherA.id },
      { student_id: fx.studentB1.id, song_id: song, assigned_by: fx.teacherB.id },
    ]);
    if (error) throw new Error(`seed repertoire failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses an anonymous caller and a student', async () => {
    actAsAnonymous();
    expect((await stats()).status).toBe(401);
    await actAs(fx.studentA1);
    expect((await stats()).status).toBe(403);
  });

  it.each(['teacherA', 'teacherB'] as const)('%s counts one student: their own', async (who) => {
    await actAs(fx[who]);

    const { status, json } = await stats();

    expect(status).toBe(200);
    expect(json.summary.totalStudentsLearning).toBe(1);
  });

  it('the admin counts the students of both teachers', async () => {
    await actAs(admin);

    const { status, json } = await stats();

    expect(status).toBe(200);
    expect(json.summary.totalStudentsLearning).toBeGreaterThanOrEqual(2);
  });
});
