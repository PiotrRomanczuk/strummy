/**
 * The iOS widget endpoint with a real API key on the dev stack (#3735): the
 * key owner sees their own name and upcoming lessons, nobody else's.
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
import { GET } from './route';

type Widget = { user: { name: string; role: string }; lessons: { id: string }[] };

describeIfRls('/api/widget/dashboard with an API key', () => {
  let fx: TwoTeacherFixture;
  let key: SeededApiKey;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Upcoming lessons for both teachers; only B's may show.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { scheduled_at: tomorrow });
    await updateRow(fx.service, 'lessons', fx.lessonB.id, { scheduled_at: tomorrow });
    key = await seedApiKey(fx.service, fx.teacherB.userId, `widget-${Date.now().toString(36)}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(fx.service, key ? [key.id] : []);
    await fx.cleanup();
  });

  it("shows the key owner's name and only their own upcoming lessons", async () => {
    actAsAnonymous();
    const { status, json } = await readResponse<Widget>(
      await GET(apiRequest('/api/widget/dashboard', { bearer: key.key }))
    );
    expect(status).toBe(200);
    expect(json.user.role).toBe('teacher');
    expect(json.user.name).not.toBe('User');
    expect(json.lessons.map((l) => l.id)).toEqual([fx.lessonB.id]);
  });
});
