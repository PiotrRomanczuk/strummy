/**
 * /api/assignments on the real database: who reaches whose homework.
 *
 * The list and the create run on the service role, so they are scoped by hand
 * (`buildAssignmentQuery`, `canActOnStudent` — #1261) and nothing else stands
 * between one teacher and another teacher's students. The [id] routes: see
 * `[id]/route.rls.test.ts`.
 * Real route handlers through `withApiAuth`, real sessions (`actAs`) and real
 * `api_keys` rows; every write is checked by reading the row back.
 *
 * @see app/api/assignments/route.ts
 * @see app/api/assignments/handlers.ts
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
  const extraAccounts: string[] = [];

  /** One more account, deleted with the suite's. */
  const account = async (
    role: 'admin' | 'teacher' | 'student',
    label: string,
    over: Record<string, unknown> = {}
  ) => {
    const user = await createRlsUser(fx.service, role, `${label}-${token}`, {
      is_development: false,
      ...over,
    });
    extraAccounts.push(user.userId);
    return user;
  };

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
    const failures: string[] = [];
    for (const userId of extraAccounts) {
      const { error } = await fx.service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`account cleanup failed: ${failures.join('; ')}`);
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

    it("an admin sees both teachers' assignments", async () => {
      await actAs(await account('admin', 'list'));
      // The search keeps everybody else's rows on the shared database out of the answer.
      const { status, ids } = await list(`?search=${token}&sortField=created_at&sortDirection=asc`);
      expect(status).toBe(200);
      expect(ids).toEqual([assignmentA, assignmentB]);
    });

    it('an account without a role sees nothing, not even homework in its own name', async () => {
      const nobody = await account('student', 'no-role', { is_student: false });
      const own = await seedRow(fx.service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: nobody.id,
        title: 'RLS homework of an account without a role',
      });
      createdIds.push(own);
      await actAs(nobody);
      expect(await list()).toEqual({ status: 200, ids: [] });
      await fx.service.from('assignments').delete().eq('id', own);
    });
  });

  describe('GET /api/assignments — filters and order', () => {
    let lessonId: string;
    let songId: string;
    /** Id → title. The accounts, the lesson and the homework go in the outer `afterAll`. */
    const homework = new Map<string, string>();

    beforeAll(async () => {
      const teacher = await account('teacher', 'filters');
      const student = await account('student', 'filters');
      const pair = { teacher_id: teacher.id, student_id: student.id };
      lessonId = await seedRow(fx.service, 'lessons', {
        ...pair,
        scheduled_at: '2031-05-01T10:00:00Z',
      });
      songId = await fx.seedSong('homework filters');
      for (const [name, values] of [
        ['Barre', { description: 'with a metronome', due_date: '2031-05-10', lesson_id: lessonId }],
        ['Arpeggio', { status: 'completed', due_date: '2031-05-20', song_id: songId }],
        ['Chords', { due_date: '2031-05-31' }],
      ] as const) {
        homework.set(
          await seedRow(fx.service, 'assignments', { ...pair, title: name, ...values }),
          name
        );
      }
      await actAs(teacher);
    }, 30_000);

    const names = async (query: string) => {
      const { status, ids } = await list(`?${query}`);
      expect(status).toBe(200);
      return ids.map((id) => homework.get(id));
    };

    it.each([
      ['its lesson', () => `lesson_id=${lessonId}`, ['Barre']],
      ['its song', () => `song_id=${songId}`, ['Arpeggio']],
      ['its status', () => 'status=completed', ['Arpeggio']],
      ['a part of the title, in any case', () => 'search=CHOR', ['Chords']],
      ['a word of the description', () => 'search=metronome', ['Barre']],
      [
        'a first due day, included',
        () => 'due_date_from=2031-05-20T00:00:00Z',
        ['Arpeggio', 'Chords'],
      ],
      ['a last due day, included', () => 'due_date_to=2031-05-20T00:00:00Z', ['Arpeggio', 'Barre']],
    ])('finds homework by %s', async (_by, query, expected) => {
      expect((await names(query())).sort()).toEqual(expected);
    });

    it('lists the newest first, or in the order asked for', async () => {
      expect(await names('')).toEqual(['Chords', 'Arpeggio', 'Barre']);
      expect(await names('sortField=title&sortDirection=asc')).toEqual([
        'Arpeggio',
        'Barre',
        'Chords',
      ]);
      expect(await names('sortField=due_date&sortDirection=asc')).toEqual([
        'Barre',
        'Arpeggio',
        'Chords',
      ]);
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
      const { status, json } = await readResponse(
        await post(undefined, body(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(403);
      expect(json.error).toBe('Only teachers and admins can create assignments');
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);
    });

    it('refuses a deleted lesson, and one of another teacher or another student; takes a live one of the pair', async () => {
      actAsAnonymous();
      const lesson = (over: Record<string, unknown> = {}) =>
        seedRow(fx.service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          scheduled_at: '2026-01-05T10:00:00Z',
          ...over,
        });
      const [live, deleted] = [
        await lesson(),
        await lesson({ deleted_at: '2026-01-06T10:00:00Z' }),
      ];
      // New accounts: a lesson makes its teacher the student's teacher, and the other tests count on who teaches whom.
      const halfMatching = [
        await lesson({ teacher_id: (await account('teacher', 'other-teacher')).id }),
        await lesson({ student_id: (await account('student', 'other-student')).id }),
      ];
      const own = body(fx.teacherA.id, fx.studentA1.id);

      const refused = await readResponse(await post(keyA.key, { ...own, lesson_id: deleted }));
      expect(refused).toMatchObject({ status: 400, json: { error: 'Lesson not found' } });

      for (const lesson_id of halfMatching) {
        expect(await readResponse(await post(keyA.key, { ...own, lesson_id }))).toEqual({
          status: 400,
          json: { error: 'Lesson does not match specified teacher and student' },
        });
      }
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);

      const taken = await readResponse(await post(keyA.key, { ...own, lesson_id: live }));
      expect(taken).toMatchObject({ status: 201, json: { lesson_id: live } });
      createdIds.push(taken.json.id as string);
      await fx.service
        .from('assignments')
        .delete()
        .eq('id', taken.json.id as string);
    });

    it("teacher A's API key assigns to their own student (201) — the refusals are not blanket", async () => {
      const before = (await pairCount(fx.teacherA.id, fx.studentA1.id)) ?? 0;
      actAsAnonymous();
      const { status, json } = await readResponse(
        await post(keyA.key, body(fx.teacherA.id, fx.studentA1.id))
      );
      expect(status).toBe(201);
      createdIds.push(json.id as string);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(before + 1);
    });

    it("an admin assigns homework in a teacher's name to a student they do not teach", async () => {
      await actAs(await account('admin', 'create'));
      const { status, json } = await readResponse(
        await post(undefined, body(fx.teacherB.id, fx.studentB1.id))
      );
      expect(status).toBe(201);
      createdIds.push(json.id as string);
      expect(json).toMatchObject({ teacher_id: fx.teacherB.id, student_id: fx.studentB1.id });
      expect(await pairCount(fx.teacherB.id, fx.studentB1.id)).toBe(2);
    });
  });
});
