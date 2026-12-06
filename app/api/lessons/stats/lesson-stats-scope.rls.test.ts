/**
 * Lesson statistics on the real database: a teacher's numbers — and the
 * student names and e-mails in the leaderboard — come from their own lessons
 * only (#1261).
 *
 * /advanced and /daily read with the service role (they are called with API
 * keys too), so the `teacher_id` scope in the route is the whole boundary;
 * lesson-stats-scope.unit.test.ts checks that the filter is added, this file
 * checks what a second teacher actually gets back. /api/lessons/stats reads
 * with the caller's cookie client, so RLS decides there.
 *
 * @see app/api/lessons/stats/advanced/route.ts
 * @see app/api/lessons/stats/daily/route.ts
 * @see app/api/lessons/stats/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/lib/testing/rls/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET as GET_ADVANCED } from './advanced/route';
import { GET as GET_DAILY } from './daily/route';
import { GET as GET_STATS } from './route';

type Advanced = {
  overview: { totalLessons: number; uniqueStudents: number };
  studentLeaderboard: { name: string; email: string }[];
};
type Daily = { day: string; value: number }[];

describeIfRls('lesson statistics — scoped to the teacher, on the real database', () => {
  let fx: TwoTeacherFixture;
  let keyB: SeededApiKey;

  const advanced = async (bearer?: string) =>
    readResponse<Advanced>(
      await GET_ADVANCED(apiRequest('/api/lessons/stats/advanced', { bearer }))
    );
  const daily = async (bearer?: string) =>
    readResponse<Daily>(await GET_DAILY(apiRequest('/api/lessons/stats/daily', { bearer })));
  const totalOf = async (query = '') =>
    readResponse<{ total: number }>(await GET_STATS(apiRequest(`/api/lessons/stats${query}`)));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    keyB = await seedApiKey(fx.service, fx.teacherB.userId, `stats-b-${tag}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(fx.service, keyB ? [keyB.id] : []);
    await fx.cleanup();
  });

  const onlyStudentB1 = (body: Advanced) => {
    expect(body.overview).toMatchObject({ totalLessons: 1, uniqueStudents: 1 });
    expect(body.studentLeaderboard.map((row) => row.email)).toEqual([fx.studentB1.email]);
  };

  it('/advanced: teacher B sees only their own student, with a session or an API key', async () => {
    await actAs(fx.teacherB);
    const bySession = await advanced();
    expect(bySession.status).toBe(200);
    onlyStudentB1(bySession.json);

    actAsAnonymous();
    const byKey = await advanced(keyB.key);
    expect(byKey.status).toBe(200);
    onlyStudentB1(byKey.json);
    expect(JSON.stringify(byKey.json)).not.toContain(fx.studentA1.email);
  });

  it('/advanced: teacher A sees only their own student — the scope is per teacher', async () => {
    await actAs(fx.teacherA);
    const { json } = await advanced();
    expect(json.studentLeaderboard.map((row) => row.email)).toEqual([fx.studentA1.email]);
  });

  it('/daily: teacher B counts only their own lesson', async () => {
    actAsAnonymous();
    const { status, json } = await daily(keyB.key);
    expect(status).toBe(200);
    expect(json.reduce((sum, day) => sum + day.value, 0)).toBe(1);
  });

  it('students and anonymous callers get no studio statistics', async () => {
    await actAs(fx.studentA1);
    expect((await advanced()).status).toBe(403);
    expect((await daily()).status).toBe(403);
    actAsAnonymous();
    expect((await advanced()).status).toBe(401);
    expect((await daily()).status).toBe(401);
  });

  it("/api/lessons/stats: teacher B's totals exclude teacher A's student, and filter syntax is refused", async () => {
    await actAs(fx.teacherB);
    expect((await totalOf()).json.total).toBe(1);
    expect((await totalOf(`?userId=${fx.studentA1.id}`)).json.total).toBe(0);
    const injected = encodeURIComponent(`${fx.studentA1.id},id.not.is.null`);
    expect((await totalOf(`?userId=${injected}`)).status).toBe(400);
  });
});
