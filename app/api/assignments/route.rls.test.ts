/**
 * /api/assignments and /api/assignments/[id] on the real database: who
 * reaches whose homework.
 *
 * The list and the create run on the service role, so they are scoped by hand
 * (`buildAssignmentQuery`, `canActOnStudent` — #1261) and nothing else stands
 * between one teacher and another teacher's students. The [id] routes use the
 * caller's cookie client, so RLS (#1261's assignments policies) decides there.
 * Real route handlers through `withApiAuth`, real sessions (`actAs`) and real
 * `api_keys` rows; every write is checked by reading the row back.
 *
 * @see app/api/assignments/route.ts
 * @see app/api/assignments/handlers.ts
 * @see app/api/assignments/[id]/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/lib/testing/rls/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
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
import { DELETE, GET as GET_ONE, PATCH } from './[id]/route';

type AssignmentList = { assignments: { id: string }[] };

describeIfRls('/api/assignments — teacher and student isolation on the real database', () => {
  let fx: TwoTeacherFixture;
  let keyA: SeededApiKey;
  let keyB: SeededApiKey;
  let assignmentA: string;
  let assignmentB: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const title = `RLS api assignment ${token}`;
  const createdIds: string[] = [];

  const pairCount = async (teacherId: string, studentId: string) => {
    const { count } = await fx.service
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .eq('title', title);
    return count;
  };
  const list = async (query = '', bearer?: string) => {
    const response = await GET(apiRequest(`/api/assignments${query}`, { bearer }));
    const { status, json } = await readResponse<AssignmentList>(response);
    return { status, ids: (json.assignments ?? []).map((a) => a.id) };
  };
  const one = (id: string) => ({ params: Promise.resolve({ id }) });
  const rowOf = async (id: string) => {
    const { data } = await fx.service
      .from('assignments')
      .select('title, student_id, deleted_at')
      .eq('id', id)
      .maybeSingle();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    const seed = (teacher_id: string, student_id: string) =>
      seedRow(fx.service, 'assignments', { teacher_id, student_id, title });
    assignmentA = await seed(fx.teacherA.id, fx.studentA1.id);
    assignmentB = await seed(fx.teacherB.id, fx.studentB1.id);
    createdIds.push(assignmentA, assignmentB);
    keyA = await seedApiKey(fx.service, fx.teacherA.userId, `assignments-a-${token}`);
    keyB = await seedApiKey(fx.service, fx.teacherB.userId, `assignments-b-${token}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // The 201 queues an "assignment created" notification for the student.
    await fx.service.from('notification_queue').delete().in('entity_id', createdIds);
    await fx.service.from('assignments').delete().in('id', createdIds);
    await deleteApiKeys(fx.service, [keyA?.id, keyB?.id].filter(Boolean) as string[]);
    await fx.cleanup();
  });

  describe('GET /api/assignments (service role, scoped by the handler)', () => {
    it('refuses an anonymous caller (401)', async () => {
      actAsAnonymous();
      expect((await list()).status).toBe(401);
    });

    it('teacher B sees only their own assignment, with a session or an API key', async () => {
      await actAs(fx.teacherB);
      expect((await list()).ids).toEqual([assignmentB]);
      actAsAnonymous();
      expect((await list('', keyB.key)).ids).toEqual([assignmentB]);
    });

    it("teacher B's filters cannot reach teacher A's rows", async () => {
      await actAs(fx.teacherB);
      expect((await list(`?student_id=${fx.studentA1.id}`)).ids).toEqual([]);
      expect((await list(`?teacher_id=${fx.teacherA.id}`)).ids).toEqual([]);
      const injected = encodeURIComponent(`x%,teacher_id.eq.${fx.teacherA.id}`);
      expect((await list(`?search=${injected}`)).ids).toEqual([]);
    });

    it("student A1 sees only their own assignment, even when asking for B1's", async () => {
      await actAs(fx.studentA1);
      expect((await list()).ids).toEqual([assignmentA]);
      expect((await list(`?student_id=${fx.studentB1.id}`)).ids).toEqual([]);
    });
  });

  describe('POST /api/assignments (service role — the handler check is the boundary)', () => {
    const body = (teacherId: string, studentId: string) => ({
      teacher_id: teacherId,
      student_id: studentId,
      title,
    });
    const post = (bearer: string | undefined, payload: Record<string, unknown>) =>
      POST(apiRequest('/api/assignments', { bearer, body: payload }));

    it("teacher B's API key cannot assign homework to teacher A's student", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await post(keyB.key, body(fx.teacherB.id, fx.studentA1.id))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('You can only create assignments for your own students');
      expect(await pairCount(fx.teacherB.id, fx.studentA1.id)).toBe(0);
    });

    it("teacher B's API key cannot write in teacher A's name", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await post(keyB.key, body(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('Teachers can only create assignments for themselves');
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);
    });

    it('a student session cannot create assignments', async () => {
      await actAs(fx.studentA1);
      const { status } = await readResponse(
        await post(undefined, body(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(403);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);
    });

    it("teacher A's API key assigns to their own student (201) — the refusals are not blanket", async () => {
      actAsAnonymous();
      const { status, json } = await readResponse(
        await post(keyA.key, body(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(201);
      createdIds.push(json.id as string);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(2);
    });
  });

  describe('/api/assignments/[id] (cookie client — RLS decides)', () => {
    it("teacher B can neither read, edit nor delete teacher A's assignment", async () => {
      await actAs(fx.teacherB);
      const path = `/api/assignments/${assignmentA}`;
      expect((await GET_ONE(apiRequest(path), one(assignmentA))).status).toBe(404);
      const patch = apiRequest(path, { method: 'PATCH', body: { title: 'RLS hijacked' } });
      expect((await PATCH(patch, one(assignmentA))).status).toBe(404);
      const remove = apiRequest(path, { method: 'DELETE' });
      expect((await DELETE(remove, one(assignmentA))).status).toBe(404);
      expect(await rowOf(assignmentA)).toMatchObject({ title, deleted_at: null });
    });

    it("student B1 cannot read student A1's assignment", async () => {
      await actAs(fx.studentB1);
      const response = await GET_ONE(
        apiRequest(`/api/assignments/${assignmentA}`),
        one(assignmentA)
      );
      expect(response.status).toBe(404);
    });

    it("teacher A cannot move their own assignment to teacher B's student", async () => {
      await actAs(fx.teacherA);
      const path = `/api/assignments/${assignmentA}`;
      const patch = apiRequest(path, { method: 'PATCH', body: { student_id: fx.studentB1.id } });
      expect((await PATCH(patch, one(assignmentA))).status).not.toBe(200);
      expect(await rowOf(assignmentA)).toMatchObject({ student_id: fx.studentA1.id });
    });

    it('student A1 may not edit anything but the status of their own assignment', async () => {
      await actAs(fx.studentA1);
      const path = `/api/assignments/${assignmentA}`;
      const patch = apiRequest(path, { method: 'PATCH', body: { title: 'RLS student edit' } });
      expect((await PATCH(patch, one(assignmentA))).status).toBe(403);
      expect(await rowOf(assignmentA)).toMatchObject({ title });
    });
  });
});
