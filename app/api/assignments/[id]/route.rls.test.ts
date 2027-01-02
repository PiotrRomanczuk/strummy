/**
 * /api/assignments/[id] on the real database, both ways in. A session queries
 * as itself, so RLS decides; an API key has no session, so the handlers' role,
 * row and own-student checks decide. Real route handlers through
 * `withApiAuth`; every write is checked by reading the row back.
 *
 * @see app/api/assignments/[id]/route.ts
 * @see app/api/assignments/[id]/update-handler.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  closeCollaboration,
  createRlsUser,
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
import { DELETE, GET, PATCH } from './route';

describeIfRls('/api/assignments/[id] on the real database', () => {
  let fx: TwoTeacherFixture;
  const keys: Record<'teacherA' | 'teacherB' | 'studentA1', SeededApiKey> = {} as never;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const title = `RLS api assignment ${token}`;
  const createdIds: string[] = [];
  let studentA2: Awaited<ReturnType<typeof createRlsUser>> | undefined;

  /** Homework teacher A gave student A1. */
  const homework = async (status = 'not_started') => {
    const id = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title,
      status,
    });
    createdIds.push(id);
    return id;
  };
  /** A lesson of teacher A with student A1, unless told otherwise. */
  const lesson = (over: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      scheduled_at: '2026-01-05T10:00:00Z',
      ...over,
    });
  const call = async (
    handler: typeof PATCH,
    id: string,
    init: { method: 'GET' | 'PATCH' | 'DELETE'; bearer?: string; body?: unknown }
  ) =>
    readResponse(
      (await handler(apiRequest(`/api/assignments/${id}`, init), {
        params: Promise.resolve({ id }),
      })) as Response
    );
  const get = (id: string, bearer?: string) => call(GET, id, { method: 'GET', bearer });
  const patch = (id: string, body: unknown, bearer?: string) =>
    call(PATCH, id, { method: 'PATCH', body, bearer });
  const remove = (id: string, bearer?: string) => call(DELETE, id, { method: 'DELETE', bearer });
  const rowOf = async (id: string) => {
    const { data } = await fx.service
      .from('assignments')
      .select('title, status, student_id, lesson_id, deleted_at')
      .eq('id', id)
      .single();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    for (const who of ['teacherA', 'teacherB', 'studentA1'] as const) {
      keys[who] = await seedApiKey(fx.service, fx[who].userId, `assignment-${who}-${token}`);
    }
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('assignments').delete().in('id', createdIds);
    await deleteApiKeys(
      fx.service,
      Object.values(keys).map((key) => key.id)
    );
    const account = studentA2 && (await fx.service.auth.admin.deleteUser(studentA2.userId));
    await fx.cleanup();
    if (account?.error) throw new Error(`student cleanup failed: ${account.error.message}`);
  });

  describe('with a session (RLS decides)', () => {
    it('teacher A reads, renames and deletes their own assignment', async () => {
      const id = await homework();
      await actAs(fx.teacherA);
      expect(await get(id)).toMatchObject({
        status: 200,
        json: { id, title, student_profile: { id: fx.studentA1.id } },
      });

      const renamed = { title: 'RLS new title' };
      expect(await patch(id, renamed)).toMatchObject({ status: 200, json: { id, ...renamed } });
      expect(await rowOf(id)).toMatchObject({ ...renamed, status: 'not_started' });

      expect(await remove(id)).toEqual({
        status: 200,
        json: { message: 'Assignment deleted successfully' },
      });
      // The row stays, marked as deleted.
      expect((await rowOf(id))?.deleted_at).toEqual(expect.any(String));
    });

    it("teacher B can neither read, edit nor delete teacher A's assignment", async () => {
      const id = await homework();
      await actAs(fx.teacherB);
      expect((await get(id)).status).toBe(404);
      expect((await patch(id, { title: 'RLS other title' })).status).toBe(404);
      expect((await remove(id)).status).toBe(404);
      expect(await rowOf(id)).toMatchObject({ title, deleted_at: null });
    });

    it("student B1 cannot read student A1's assignment", async () => {
      const id = await homework();
      await actAs(fx.studentB1);
      expect((await get(id)).status).toBe(404);
    });

    it("teacher A cannot move their own assignment to teacher B's student", async () => {
      const id = await homework();
      await actAs(fx.teacherA);
      expect((await patch(id, { student_id: fx.studentB1.id })).status).toBe(400);
      expect(await rowOf(id)).toMatchObject({ student_id: fx.studentA1.id });
    });

    it('links only a live lesson of the same teacher and student', async () => {
      const id = await homework();
      await actAs(fx.teacherA);
      studentA2 = await createRlsUser(fx.service, 'student', `a2-${token}`);
      const own = await lesson();
      const refused: [lessonId: string, error: string][] = [
        [
          await lesson({ student_id: studentA2.id }),
          'Lesson does not match specified teacher and student',
        ],
        // Row level security hides another teacher's lesson.
        [fx.lessonB.id, 'Lesson not found'],
        [await lesson({ deleted_at: '2026-01-06T10:00:00Z' }), 'Lesson not found'],
      ];
      for (const [lesson_id, error] of refused) {
        expect(await patch(id, { lesson_id })).toEqual({ status: 400, json: { error } });
      }
      expect(await rowOf(id)).toMatchObject({ lesson_id: null });
      expect((await patch(id, { lesson_id: own })).status).toBe(200);
      expect(await rowOf(id)).toMatchObject({ lesson_id: own });
      expect((await patch(id, { lesson_id: null })).status).toBe(200);
    });

    it('a cancelled assignment stays cancelled', async () => {
      const id = await homework('cancelled');
      await actAs(fx.teacherA);
      expect((await patch(id, { status: 'completed' })).status).toBe(400);
      expect(await rowOf(id)).toMatchObject({ status: 'cancelled' });
    });
  });

  describe('the owning student', () => {
    beforeEach(() => actAs(fx.studentA1));

    it('starts their homework', async () => {
      const id = await homework();
      const { status, json } = await patch(id, { status: 'in_progress' });
      expect(status).toBe(200);
      expect(json).toMatchObject({ id, status: 'in_progress' });
      expect(await rowOf(id)).toMatchObject({ status: 'in_progress' });
    });

    it('neither reopens a completed one nor cancels an open one', async () => {
      const [done, open] = [await homework('completed'), await homework()];
      expect((await patch(done, { status: 'in_progress' })).status).toBe(400);
      expect((await patch(open, { status: 'cancelled' })).status).toBe(400);
      expect(await rowOf(done)).toMatchObject({ status: 'completed' });
      expect(await rowOf(open)).toMatchObject({ status: 'not_started' });
    });

    it('changes nothing but the status', async () => {
      const id = await homework();
      expect((await patch(id, { title: 'RLS student edit' })).status).toBe(403);
      expect(await rowOf(id)).toMatchObject({ title });
    });
  });

  describe('with an API key (the handler checks decide)', () => {
    beforeEach(() => actAsAnonymous());

    it('teacher A reads, edits and deletes their own assignment', async () => {
      const id = await homework();
      const { key } = keys.teacherA;
      expect(await get(id, key)).toMatchObject({ status: 200, json: { id, title } });
      expect((await patch(id, { status: 'in_progress' }, key)).status).toBe(200);
      expect(await rowOf(id)).toMatchObject({ status: 'in_progress' });
      expect((await remove(id, key)).status).toBe(200);
      expect((await rowOf(id))?.deleted_at).not.toBeNull();
      expect((await get(id, key)).status).toBe(404);
    });

    it("teacher B can neither read, edit nor delete teacher A's assignment", async () => {
      const id = await homework();
      const { key } = keys.teacherB;
      const read = await get(id, key);
      expect(read.status).toBe(403);
      expect(read.json).toEqual({ error: 'Access denied' });
      // The texts matter: the check that they teach the student answers 403 as well.
      expect(await patch(id, { title: 'RLS other title' }, key)).toEqual({
        status: 403,
        json: { error: 'Access denied' },
      });
      expect(await remove(id, key)).toEqual({
        status: 403,
        json: { error: 'Only admins and the assignment creator can delete assignments' },
      });
      expect(await rowOf(id)).toMatchObject({ title, deleted_at: null });
    });

    it("teacher A cannot link teacher B's lesson", async () => {
      const id = await homework();
      const theirs = await lesson({ teacher_id: fx.teacherB.id, student_id: fx.studentB1.id });
      const refused = await patch(id, { lesson_id: theirs }, keys.teacherA.key);
      expect(refused.status).toBe(400);
      expect(refused.json).toEqual({
        error: 'Lesson does not match specified teacher and student',
      });
      expect(await rowOf(id)).toMatchObject({ lesson_id: null });
    });

    it('a student reads their own assignment and changes nothing', async () => {
      const id = await homework();
      const { key } = keys.studentA1;
      expect((await get(id, key)).status).toBe(200);
      expect((await patch(id, { status: 'in_progress' }, key)).status).toBe(403);
      expect((await remove(id, key)).status).toBe(403);
      expect(await rowOf(id)).toMatchObject({ status: 'not_started', deleted_at: null });
    });

    it('teacher A changes nothing for a student they no longer teach', async () => {
      const id = await homework();
      const { key } = keys.teacherA;
      const reopen = await closeCollaboration(fx.service, fx.teacherA.id, fx.studentA1.id);
      try {
        expect((await patch(id, { title: 'RLS late edit' }, key)).status).toBe(403);
        expect((await remove(id, key)).status).toBe(403);
        expect(await rowOf(id)).toMatchObject({ title, deleted_at: null });
      } finally {
        await reopen();
      }
    });
  });
});
