/**
 * The admin iOS widget with a real API key on the dev stack: an admin's key reads
 * the platform numbers and the coming lessons; a teacher's or a student's is refused.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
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
import { createRlsUser } from '@/lib/testing/rls/seedUser';
import { GET } from './route';

type Widget = {
  user: { role: string };
  stats: { users: { total: number }; lessons: { upcoming7Days: number } };
  upcomingLessons: { id: string; date: string; teacher: string; student: string }[];
  topTeachers: { name: string; lessons: number }[];
};

describeIfRls('/api/widget/admin with an API key', () => {
  let fx: TwoTeacherFixture;
  let adminAuthId: string | undefined;
  const keys: Record<string, SeededApiKey> = {};
  // Early enough to be among the ten nearest lessons of the shared stack.
  const soon = new Date(Date.now() + 60 * 1000).toISOString();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { scheduled_at: soon });
    const tag = `widget-admin-${Date.now().toString(36)}`;
    const admin = await createRlsUser(fx.service, 'admin', tag);
    adminAuthId = admin.userId;
    keys.admin = await seedApiKey(fx.service, admin.userId, `${tag}-a`);
    keys.teacher = await seedApiKey(fx.service, fx.teacherA.userId, `${tag}-t`);
    keys.student = await seedApiKey(fx.service, fx.studentA1.userId, `${tag}-s`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(
      fx.service,
      Object.values(keys).map((k) => k.id)
    );
    if (adminAuthId) await fx.service.auth.admin.deleteUser(adminAuthId);
    await fx.cleanup();
  });

  const call = async (key: SeededApiKey) => {
    actAsAnonymous();
    return readResponse<Widget>(await GET(apiRequest('/api/widget/admin', { bearer: key.key })));
  };

  it("gives an admin's key the numbers and the coming lessons", async () => {
    const { status, json } = await call(keys.admin);

    expect(status).toBe(200);
    expect(json.user.role).toBe('admin');
    expect(json.stats.users.total).toBeGreaterThanOrEqual(5);
    expect(json.stats.lessons.upcoming7Days).toBeGreaterThan(0);
    expect(json.upcomingLessons.every((l) => Boolean(l.date))).toBe(true);
    expect(json.upcomingLessons).toContainEqual(
      expect.objectContaining({ id: fx.lessonA.id, teacher: expect.any(String) })
    );

    const counts = json.topTeachers.map((t) => t.lessons);
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.length).toBeLessThanOrEqual(5);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it.each(['teacher', 'student'])("refuses a %s's key", async (role) => {
    const { status } = await call(keys[role]);
    expect(status).toBe(403);
  });
});
