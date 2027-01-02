/**
 * /api/lessons on the real database: who reaches whose lessons.
 *
 * GET reads with the caller's cookie client, so RLS decides; POST writes with
 * the service role (API keys have no session), so the route's own check
 * (`mayTeachStudentAs`, #1261) is the whole boundary — a mistake there would
 * let one teacher book lessons on another teacher's student. Every call runs
 * the real route handler through `withApiAuth` with a real session (`actAs`)
 * or a real `api_keys` row; every assertion reads the rows back with the
 * service role.
 *
 * @see app/api/lessons/route.ts
 * @see app/api/lessons/handlers/create.ts
 * @see lib/access/teacher-student-check.ts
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
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { GET, POST } from './route';
import { GET as GET_ONE, PUT } from './[id]/route';

type LessonList = { lessons: { id: string }[] };

describeIfRls('/api/lessons — teacher and student isolation on the real database', () => {
  let fx: TwoTeacherFixture;
  let keyA: SeededApiKey;
  let keyB: SeededApiKey;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const title = `RLS api lesson ${token}`;
  const createdLessonIds: string[] = [];
  let untaught: { id: string; userId: string; email: string } | undefined;
  let former: { id: string; userId: string } | undefined;
  let formerLessonId = '';

  const pairCount = async (teacherId: string, studentId: string) => {
    const { count, error } = await fx.service
      .from('lessons')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId);
    if (error) throw new Error(`lessons of the pair: ${error.message}`);
    return count;
  };
  const listAs = async (query = '') =>
    readResponse<LessonList>(await GET(apiRequest(`/api/lessons${query}`)));
  const postLesson = (bearer: string | undefined, body: Record<string, unknown>) =>
    POST(apiRequest('/api/lessons', { bearer, body }));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture accounts are demo accounts, which the mutation guard stops before
    // any access check; real accounts are not, so the check below is the one tested.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    keyA = await seedApiKey(fx.service, fx.teacherA.userId, `lessons-a-${token}`);
    keyB = await seedApiKey(fx.service, fx.teacherB.userId, `lessons-b-${token}`);
    untaught = await createRlsUser(fx.service, 'student', `untaught-${token}`);
    // A's collaboration with `former` ended: the first lesson (service role)
    // started it, "End collaboration" closed the link.
    former = await createRlsUser(fx.service, 'student', `former-${token}`);
    const { data: old, error: oldError } = await fx.service
      .from('lessons')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: former.id,
        title,
        scheduled_at: '2031-02-01T10:00:00.000Z',
      })
      .select('id')
      .single();
    expect(oldError).toBeNull();
    formerLessonId = old?.id ?? '';
    createdLessonIds.push(formerLessonId);
    const { data: link } = await fx.service
      .from('teacher_student_links')
      .select('id, created_at')
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', former.id)
      .is('ended_at', null)
      .single();
    // The database's own time: this machine's clock can be behind it, and a link cannot
    // end before it was created.
    const { error: endError } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: link?.created_at })
      .eq('id', link?.id ?? '');
    expect(endError).toBeNull();
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (createdLessonIds.length > 0) {
      await fx.service.from('lessons').delete().in('id', createdLessonIds);
    }
    await deleteApiKeys(fx.service, [keyA?.id, keyB?.id].filter(Boolean) as string[]);
    if (untaught) await fx.service.auth.admin.deleteUser(untaught.userId);
    if (former) await fx.service.auth.admin.deleteUser(former.userId);
    await fx.cleanup();
  });

  describe('GET', () => {
    it('refuses an anonymous caller (401)', async () => {
      actAsAnonymous();
      expect((await GET(apiRequest('/api/lessons'))).status).toBe(401);
    });

    it("teacher B lists only their own lesson, never teacher A's", async () => {
      await actAs(fx.teacherB);
      const { status, json } = await listAs();
      expect(status).toBe(200);
      expect(json.lessons.map((l) => l.id)).toEqual([fx.lessonB.id]);
    });

    it("teacher B gets nothing when asking for teacher A's student by userId or studentId", async () => {
      await actAs(fx.teacherB);
      expect((await listAs(`?userId=${fx.studentA1.id}`)).json.lessons).toEqual([]);
      expect((await listAs(`?studentId=${fx.studentA1.id}`)).json.lessons).toEqual([]);
    });

    it('refuses a userId that carries PostgREST filter syntax (400, #1112)', async () => {
      await actAs(fx.teacherB);
      const injected = encodeURIComponent(`${fx.studentA1.id},teacher_id.neq.${fx.teacherB.id}`);
      expect(await listAs(`?userId=${injected}`)).toEqual({
        status: 400,
        json: { error: 'Invalid userId' },
      });
    });

    // #3735: a key carries no session; the cookie client read as anon and the
    // list was always empty. The key now sees exactly what the session sees.
    it("teacher B's API key lists their own lesson, never teacher A's, with the real page size", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse<LessonList & { pagination: { limit: number } }>(
        await GET(apiRequest('/api/lessons', { bearer: keyB.key }))
      );
      expect(status).toBe(200);
      expect(json.lessons.map((l) => l.id)).toEqual([fx.lessonB.id]);
      expect(json.pagination.limit).toBe(50);
      const asked = await readResponse<LessonList>(
        await GET(apiRequest(`/api/lessons?studentId=${fx.studentA1.id}`, { bearer: keyB.key }))
      );
      expect(asked.json.lessons).toEqual([]);
    });

    it("an API key opens its owner's lesson and 404s on another teacher's", async () => {
      actAsAnonymous();
      const get = (id: string) =>
        GET_ONE(apiRequest(`/api/lessons/${id}`, { bearer: keyB.key }), {
          params: Promise.resolve({ id }),
        });
      expect((await get(fx.lessonB.id)).status).toBe(200);
      expect((await get(fx.lessonA.id)).status).toBe(404);
    });

    it("student A1 lists only their own lesson, never student B1's", async () => {
      await actAs(fx.studentA1);
      const { status, json } = await listAs();
      expect(status).toBe(200);
      expect(json.lessons.map((l) => l.id)).toEqual([fx.lessonA.id]);
    });
  });

  describe('POST (service role — the route check is the boundary)', () => {
    const lessonFor = (teacherId: string, studentId: string) => ({
      teacher_id: teacherId,
      student_id: studentId,
      title,
      scheduled_at: '2031-03-04T15:00:00.000Z',
    });

    it('refuses an anonymous caller (401) and writes nothing', async () => {
      const before = await pairCount(fx.teacherA.id, fx.studentA1.id);
      actAsAnonymous();
      const response = await postLesson(undefined, lessonFor(fx.teacherA.id, fx.studentA1.id));
      expect(response.status).toBe(401);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(before);
    });

    it("teacher B's API key cannot book teacher A's student (403, nothing written)", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await postLesson(keyB.key, lessonFor(fx.teacherB.id, fx.studentA1.id))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('You can only create lessons for your own students');
      expect(await pairCount(fx.teacherB.id, fx.studentA1.id)).toBe(0);
    });

    it("teacher B cannot reach teacher A's student by e-mail either", async () => {
      actAsAnonymous();
      const byEmail = {
        teacher_id: fx.teacherB.id,
        student_email: fx.studentA1.email,
        title,
        scheduled_at: '2031-03-04T15:00:00.000Z',
      };
      const { status } = await readResponse(await postLesson(keyB.key, byEmail));
      expect(status).toBe(403);
      expect(await pairCount(fx.teacherB.id, fx.studentA1.id)).toBe(0);
    });

    it("teacher B's API key cannot book a student nobody teaches (403, no lesson, no link)", async () => {
      actAsAnonymous();
      const studentId = untaught?.id ?? '';
      const { status, json } = await readResponse(
        await postLesson(keyB.key, lessonFor(fx.teacherB.id, studentId))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('You can only create lessons for your own students');
      expect(await pairCount(fx.teacherB.id, studentId)).toBe(0);
      const { count } = await fx.service
        .from('teacher_student_links')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', studentId);
      expect(count).toBe(0);
    });

    it('teacher B cannot reach an unlinked existing student by e-mail (403, no lesson, no link)', async () => {
      actAsAnonymous();
      const studentId = untaught?.id ?? '';
      const byEmail = {
        teacher_id: fx.teacherB.id,
        student_email: untaught?.email,
        title,
        scheduled_at: '2031-03-04T15:00:00.000Z',
      };
      const { status, json } = await readResponse(await postLesson(keyB.key, byEmail));
      expect(status).toBe(403);
      expect(json.error).toBe('You can only create lessons for your own students');
      expect(await pairCount(fx.teacherB.id, studentId)).toBe(0);
      const { count } = await fx.service
        .from('teacher_student_links')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', studentId);
      expect(count).toBe(0);
    });

    it('teacher B cannot write a lesson in teacher A’s name (403)', async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await postLesson(keyB.key, lessonFor(fx.teacherA.id, fx.studentB1.id))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('Teachers can only create lessons for themselves');
      expect(await pairCount(fx.teacherA.id, fx.studentB1.id)).toBe(0);
    });

    it('a student session cannot create lessons (403)', async () => {
      const before = await pairCount(fx.teacherA.id, fx.studentA1.id);
      await actAs(fx.studentA1);
      const response = await postLesson(undefined, lessonFor(fx.teacherA.id, fx.studentA1.id));
      expect(response.status).toBe(403);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(before);
    });

    it("teacher A's API key books their own student (201) — the refusals above are not blanket", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await postLesson(keyA.key, lessonFor(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(201);
      createdLessonIds.push(json.id as string);
      const lesson = {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title,
        status: 'SCHEDULED',
      };
      expect(json).toMatchObject(lesson);
      const { data: row } = await fx.service
        .from('lessons')
        .select('teacher_id, student_id, title, status')
        .eq('id', json.id as string)
        .single();
      expect(row).toEqual(lesson);
    });

    it('answers a failed insert with fixed text, never the database message (500)', async () => {
      actAsAnonymous();
      const body = lessonFor(fx.teacherA.id, fx.studentA1.id);
      const response = await withFailingRequest({ method: 'POST', table: 'lessons' }, () =>
        postLesson(keyA.key, body)
      );
      expect(await readResponse(response)).toEqual({
        status: 500,
        json: { error: 'Failed to create lesson' },
      });
    });
  });

  describe('PUT /api/lessons/[id] after a collaboration ended', () => {
    const LESSON_COLUMNS = 'teacher_id, student_id, scheduled_at, status, notes, deleted_at';
    const put = (id: string, body: Record<string, unknown>) =>
      PUT(apiRequest(`/api/lessons/${id}`, { method: 'PUT', body }), {
        params: Promise.resolve({ id }),
      });
    const readFormer = async () => {
      const { data, error } = await fx.service
        .from('lessons')
        .select(LESSON_COLUMNS)
        .eq('id', formerLessonId)
        .single();
      expect(error).toBeNull();
      return data;
    };

    it.each([
      ['edit the notes', { notes: 'po zakończeniu' }],
      ['reschedule', { scheduled_at: '2031-02-02T10:00:00.000Z' }],
      ['complete', { status: 'COMPLETED' }],
    ])('the former teacher cannot %s (403), the row is unchanged', async (_case, body) => {
      const before = await readFormer();
      await actAs(fx.teacherA);
      const { status, json } = await readResponse(await put(formerLessonId, body));
      expect(status).toBe(403);
      expect(json.error).toBe('You can only schedule lessons with your own students');
      expect(await readFormer()).toEqual(before);
      const { count } = await fx.service
        .from('teacher_student_links')
        .select('id', { count: 'exact', head: true })
        .eq('teacher_id', fx.teacherA.id)
        .eq('student_id', former?.id ?? '')
        .is('ended_at', null);
      expect(count).toBe(0);
    });
  });
});
