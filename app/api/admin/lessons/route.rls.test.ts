/**
 * /api/admin/lessons on the real database: the whole school's lessons, for an
 * admin's session and nobody else.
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
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { GET, POST } from './route';

const PATH = '/api/admin/lessons';
type LessonList = { lessons: { id: string }[]; count: number };

describeIfRls('/api/admin/lessons on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let adminKey: SeededApiKey | undefined;
  const title = `RLS admin lesson ${Date.now().toString(36)}`;

  const newLesson = () => ({
    teacher_id: fx.teacherB.id,
    student_id: fx.studentB1.id,
    title,
    scheduled_at: '2031-03-04T15:00:00.000Z',
  });
  const post = (body: unknown, bearer?: string) => POST(apiRequest(PATH, { body, bearer }));
  const savedLessons = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('teacher_id, student_id, status')
      .eq('title', title);
    expect(error).toBeNull();
    return data;
  };
  const actAsAdmin = async () => {
    if (!admin) throw new Error('no admin');
    await actAs(admin);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'admin-lessons', { is_development: false });
    adminKey = await seedApiKey(fx.service, admin.userId, 'admin-lessons');
    // Demo accounts are refused before the role check, and hidden from an admin who is not one.
    for (const user of [fx.teacherA, fx.studentA1, fx.teacherB, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  // The lesson the admin creates is teacher B's and goes with that account.
  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin], () => deleteApiKeys(fx.service, adminKey ? [adminKey.id] : []));
  });

  it('refuses a signed-out caller (401)', async () => {
    actAsAnonymous();
    expect((await GET(apiRequest(PATH))).status).toBe(401);
    expect((await post(newLesson())).status).toBe(401);
    expect(await savedLessons()).toEqual([]);
  });

  it.each(['teacherB', 'studentB1'] as const)(
    'refuses %s, even for their own lesson (403)',
    async (who) => {
      await actAs(fx[who]);
      const refused = { status: 403, json: { error: 'Forbidden' } };
      expect(await readResponse(await GET(apiRequest(PATH)))).toEqual(refused);
      expect(await readResponse(await post(newLesson()))).toEqual(refused);
      expect(await savedLessons()).toEqual([]);
    }
  );

  it("refuses an admin's API key (403)", async () => {
    actAsAnonymous();
    expect((await GET(apiRequest(PATH, { bearer: adminKey?.key }))).status).toBe(403);
    expect((await post(newLesson(), adminKey?.key)).status).toBe(403);
    expect(await savedLessons()).toEqual([]);
  });

  it("lists any teacher's lessons to an admin", async () => {
    await actAsAdmin();
    for (const lesson of [fx.lessonA, fx.lessonB]) {
      const { status, json } = await readResponse<LessonList>(
        await GET(apiRequest(`${PATH}?userId=${lesson.teacher_id}`))
      );
      expect(status).toBe(200);
      expect(json.lessons.map((row) => row.id)).toEqual([lesson.id]);
      expect(json.count).toBe(1);
    }
  });

  it('answers 500, not an empty list, when the lessons cannot be read', async () => {
    await actAsAdmin();
    const response = await withFailingRequest({ table: 'lessons' }, () => GET(apiRequest(PATH)));
    expect(response.status).toBe(500);
  });

  it("creates a lesson for another teacher's student (201)", async () => {
    await actAsAdmin();
    expect((await post(newLesson())).status).toBe(201);
    expect(await savedLessons()).toEqual([
      { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id, status: 'SCHEDULED' },
    ]);
  });
});
