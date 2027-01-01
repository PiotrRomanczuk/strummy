/**
 * `GET /api/lessons/analytics` on the real database: it answers, and a
 * teacher's and a student's numbers come from their own lessons only.
 *
 * @see app/api/lessons/analytics/route.ts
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

type Analytics = {
  overview: { totalLessons: number; averageDuration: number };
  teacherPerformance: Record<string, { totalLessons: number }>;
  timeAnalytics: { peakHours: Record<string, number> };
};

describeIfRls('lesson analytics on the real database', () => {
  let fx: TwoTeacherFixture;

  const analytics = async (query = '') =>
    readResponse<Analytics>(await GET(apiRequest(`/api/lessons/analytics${query}`)));
  const teachersIn = (json: Analytics) => Object.keys(json.teacherPerformance);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('lessons')
      .update({ duration_minutes: 45 })
      .eq('teacher_id', fx.teacherB.id);
    if (error) throw new Error('could not set the lesson duration');
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('answers a teacher with their own lesson only, whatever teacherId asks for', async () => {
    await actAs(fx.teacherB);
    const { status, json } = await analytics(`?teacherId=${fx.teacherA.id}`);

    expect(status).toBe(200);
    expect(json.overview.totalLessons).toBe(1);
    expect(json.overview.averageDuration).toBe(45);
    expect(teachersIn(json)).toEqual([fx.teacherB.id]);
    expect(Object.values(json.timeAnalytics.peakHours)).toEqual([1]);
  });

  it('answers a student with the lessons they attend', async () => {
    await actAs(fx.studentA1);
    const { status, json } = await analytics(`?studentId=${fx.studentB1.id}`);

    expect(status).toBe(200);
    expect(json.overview.totalLessons).toBe(1);
    expect(teachersIn(json)).toEqual([fx.teacherA.id]);
  });

  it('filters by day, refuses a malformed query and an anonymous caller', async () => {
    await actAs(fx.teacherA);
    expect((await analytics('?dateFrom=2000-01-01&dateTo=2000-01-31')).json.overview).toMatchObject(
      { totalLessons: 0 }
    );
    expect((await analytics('?dateFrom=yesterday')).status).toBe(400);
    actAsAnonymous();
    expect((await analytics()).status).toBe(401);
  });
});
