/**
 * Lesson statistics on the real database: a teacher's numbers — and the
 * student names and e-mails in the leaderboard — come from their own lessons
 * only (#1261).
 *
 * /advanced and /daily read with the service role (they are called with API
 * keys too), so the `teacher_id` scope in the route is the whole boundary. An
 * admin gets every teacher's lessons; deleted ones count for nobody.
 * /api/lessons/stats reads with the caller's cookie client, so RLS decides there.
 *
 * Teacher A has one lesson and a deleted one from the start, teacher B one.
 *
 * @see app/api/lessons/stats/advanced/route.ts
 * @see app/api/lessons/stats/daily/route.ts
 * @see app/api/lessons/stats/route.ts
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
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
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
  studentLeaderboard: { name: string; email: string; totalLessons: number }[];
  monthlyTrend: { month: string; total: number }[];
};
type Daily = { day: string; value: number }[];

describeIfRls('lesson statistics — scoped to the teacher, on the real database', () => {
  let fx: TwoTeacherFixture;
  let keyB: SeededApiKey;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;

  const lessonOn = (of: 'A' | 'B', scheduled_at: string, deleted_at: string | null = null) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: of === 'A' ? fx.teacherA.id : fx.teacherB.id,
      student_id: of === 'A' ? fx.studentA1.id : fx.studentB1.id,
      title: 'RLS stats lesson',
      scheduled_at,
      deleted_at,
    });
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
    admin = await createRlsUser(fx.service, 'admin', `stats-${tag}`);
    const now = new Date().toISOString();
    await lessonOn('A', now, now);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin], () => deleteApiKeys(fx.service, keyB ? [keyB.id] : []));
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

  it('/advanced: teacher A sees only their own student, without the deleted lesson', async () => {
    await actAs(fx.teacherA);
    const { json } = await advanced();
    expect(json.overview).toMatchObject({ totalLessons: 1, uniqueStudents: 1 });
    expect(json.studentLeaderboard).toEqual([
      expect.objectContaining({ email: fx.studentA1.email, totalLessons: 1 }),
    ]);
  });

  it('/daily: teacher B counts only their own lesson', async () => {
    actAsAnonymous();
    const { status, json } = await daily(keyB.key);
    expect(status).toBe(200);
    expect(json.reduce((sum, day) => sum + day.value, 0)).toBe(1);
  });

  it('/daily: teacher A counts only their own lesson, without the deleted one', async () => {
    await actAs(fx.teacherA);
    expect((await daily()).json.reduce((sum, day) => sum + day.value, 0)).toBe(1);
  });

  it('students and anonymous callers get no studio statistics', async () => {
    await actAs(fx.studentA1);
    expect((await advanced()).status).toBe(403);
    expect((await daily()).status).toBe(403);
    actAsAnonymous();
    expect((await advanced()).status).toBe(401);
    expect((await daily()).status).toBe(401);
    expect((await totalOf()).status).toBe(401);
  });

  it("/api/lessons/stats: teacher B's totals exclude teacher A's student, and filter syntax is refused", async () => {
    await actAs(fx.teacherB);
    expect((await totalOf()).json.total).toBe(1);
    expect((await totalOf(`?userId=${fx.studentA1.id}`)).json.total).toBe(0);
    const injected = encodeURIComponent(`${fx.studentA1.id},id.not.is.null`);
    expect((await totalOf(`?userId=${injected}`)).status).toBe(400);
  });

  // Known fault: this route alone counts deleted lessons too.
  it.failing('/api/lessons/stats: a deleted lesson does not count', async () => {
    await actAs(fx.teacherA);
    expect((await totalOf()).json.total).toBe(1);
  });

  describe('an admin', () => {
    // The admin's numbers cover the whole shared database, so each route is asked about a
    // moment of this run: a month centuries ago, and a day early in the year /daily shows
    // (both read the oldest lessons first).
    const month = `${1000 + Math.floor(Math.random() * 800)}-05`;
    const early = new Date();
    early.setFullYear(early.getFullYear() - 1);
    early.setDate(early.getDate() + 2);
    const inMonth = async () =>
      (await advanced()).json.monthlyTrend.find((row) => row.month === month)?.total ?? 0;
    const earlyDay = early.toISOString().slice(0, 10);
    const onDay = async () => (await daily()).json.find(({ day }) => day === earlyDay)?.value ?? 0;
    /** Everybody's lessons of that day that are not deleted. */
    const savedOnDay = async () => {
      const { count, error } = await fx.service
        .from('lessons')
        .select('id', { count: 'exact', head: true })
        .is('deleted_at', null)
        .gte('scheduled_at', `${earlyDay}T00:00:00Z`)
        .lte('scheduled_at', `${earlyDay}T23:59:59.999999Z`);
      if (error) throw new Error(`lessons of the day: ${error.message}`);
      return count ?? 0;
    };

    beforeAll(async () => {
      for (const moment of [`${month}-10T12:00:00Z`, early.toISOString()]) {
        await lessonOn('A', moment);
        await lessonOn('B', moment);
        await lessonOn('B', moment, new Date().toISOString());
      }
    });

    it("/advanced: gets both teachers' lessons, each teacher their own, nobody the deleted one", async () => {
      await actAs(fx.teacherA);
      expect(await inMonth()).toBe(1);
      await actAs(fx.teacherB);
      expect(await inMonth()).toBe(1);
      await actAs(admin!);
      expect(await inMonth()).toBe(2);
    });

    it("/daily: gets both teachers' lessons of a day, each teacher their own, nobody the deleted one", async () => {
      await actAs(fx.teacherA);
      expect(await onDay()).toBe(1);
      await actAs(fx.teacherB);
      expect(await onDay()).toBe(1);
      await actAs(admin!);
      // Somebody else's lesson may fall on that day as well, or be saved during the call.
      const before = await savedOnDay();
      const counted = await onDay();
      expect(before).toBeGreaterThanOrEqual(2);
      expect([before, await savedOnDay()]).toContain(counted);
    });
  });
});
