/** /api/lessons/bulk on the real database: what a teacher's batch really writes, and to whose lessons. */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, POST, PUT } from './route';

type BulkResult = {
  success: number;
  failed: number;
  created: { id: string }[];
  updated: { id: string }[];
  deleted: string[];
  errors: { error: string }[];
};

describeIfRls('/api/lessons/bulk on the real database', () => {
  let fx: TwoTeacherFixture;

  const send = async (method: 'POST' | 'PUT' | 'DELETE', body: unknown) =>
    readResponse<BulkResult>(
      await { POST, PUT, DELETE }[method](apiRequest('/api/lessons/bulk', { method, body }))
    );
  const newLesson = (studentId: string) => ({
    teacher_id: fx.teacherA.id,
    student_id: studentId,
    scheduled_at: new Date(Date.now() + 86_400_000).toISOString(),
    duration_minutes: 45,
    format: 'video',
  });
  const seedLesson = () =>
    seedRow(fx.service, 'lessons', { ...newLesson(fx.studentA1.id), title: 'before' });
  const rows = async (ids: string[]) => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('id, title, deleted_at')
      .in('id', ids);
    expect(error).toBeNull();
    return ids.map((id) => data?.find((row) => row.id === id));
  };
  const deleted = (ids: string[]) =>
    ids.map((id) => ({ id, title: 'before', deleted_at: expect.any(String) }));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts are stopped by the mutation guard before the insert, and demo
    // data is hidden from real accounts: teacher B's pair must be real too, or that
    // rule alone would keep their lesson safe below.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentB1])
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
  }, 60_000);

  // Every lesson here belongs to a fixture teacher and goes with the account.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('creates the lessons of a teacher, each at its time, with their length and format', async () => {
    await actAs(fx.teacherA);
    const asked = [
      { scheduled_at: '2031-05-06T10:00:00+00:00', duration_minutes: 45, format: 'video' },
      { scheduled_at: '2031-05-13T15:30:00+00:00', duration_minutes: 60, format: 'in_person' },
    ];
    const lessons = asked.map((own) => ({ ...newLesson(fx.studentA1.id), ...own }));
    const { status, json } = await send('POST', { lessons });

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 2,
      failed: 0,
    });
    const { data } = await fx.service
      .from('lessons')
      .select('scheduled_at, duration_minutes, format, status')
      .in(
        'id',
        json.created.map((row) => row.id)
      )
      .order('scheduled_at');
    expect(data).toEqual(asked.map((own) => ({ ...own, status: 'SCHEDULED' })));
  });

  it("creates the good lessons of a batch, not the invalid one or another teacher's student", async () => {
    await actAs(fx.teacherA);
    const { status, json } = await send('POST', {
      lessons: [{ title: 'no people' }, newLesson(fx.studentB1.id), newLesson(fx.studentA1.id)],
    });

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 1,
      failed: 2,
    });
    // Fixed text: the database's own message stays in the log.
    expect(json.errors.map((entry) => entry.error)).toEqual([
      'Validation failed',
      'Failed to create lesson',
    ]);
    const { count } = await fx.service
      .from('lessons')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentB1.id);
    expect(count).toBe(0);
  });

  it("changes the teacher's own lessons and leaves another teacher's as it was", async () => {
    const own = [await seedLesson(), await seedLesson()];
    const [foreignBefore] = await rows([fx.lessonB.id]);
    await actAs(fx.teacherA);
    const { status, json } = await send('PUT', {
      updates: [
        { id: own[0], title: 'after' },
        { id: fx.lessonB.id, title: 'after' },
        { title: 'no id' },
        { id: own[0], duration_minutes: 5 },
        { id: own[1], title: 'also after' },
      ],
    });

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 2,
      failed: 3,
    });
    expect(json.updated.map((row) => row.id)).toEqual(own);
    expect(json.errors[1].error).toBe('Lesson ID is required');
    expect(json.errors[2].error).toBe('Validation failed');
    expect(await rows([...own, fx.lessonB.id])).toEqual([
      { id: own[0], title: 'after', deleted_at: null },
      { id: own[1], title: 'also after', deleted_at: null },
      foreignBefore,
    ]);
  });

  it("deletes the teacher's own lessons softly and counts each of them", async () => {
    const own = [await seedLesson(), await seedLesson(), await seedLesson()];
    await actAs(fx.teacherA);
    const { status, json } = await send('DELETE', { lessonIds: own });

    expect(status).toBe(200);
    expect(json).toMatchObject({ success: 3, failed: 0, deleted: own });
    expect(await rows(own)).toEqual(deleted(own));
  });

  it("leaves another teacher's lesson in a batch as it was and deletes the own one", async () => {
    const own = await seedLesson();
    const [foreignBefore] = await rows([fx.lessonB.id]);
    await actAs(fx.teacherA);
    const { json } = await send('DELETE', { lessonIds: [fx.lessonB.id, own] });

    expect(json.deleted).toContain(own);
    expect(foreignBefore?.deleted_at).toBeNull();
    expect(await rows([fx.lessonB.id, own])).toEqual([foreignBefore, ...deleted([own])]);
  });

  // Known fault: an update that reaches no row is no error, so the route counts it as deleted.
  // Drop `.failing` once the route looks at what it changed.
  it.failing("does not report another teacher's lesson as deleted", async () => {
    await actAs(fx.teacherA);
    const { json } = await send('DELETE', { lessonIds: [fx.lessonB.id] });
    expect(json).not.toMatchObject({ deleted: [fx.lessonB.id] });
  });

  it('reports an id the database refuses as failed, not deleted, and goes on', async () => {
    const own = [await seedLesson(), await seedLesson()];
    await actAs(fx.teacherA);
    const lessonIds = [own[0], 'not-a-uuid', own[1]];
    const { status, json } = await send('DELETE', { lessonIds });

    expect(status).toBe(200);
    const errors = [{ index: 1, lessonId: 'not-a-uuid' }];
    expect(json).toMatchObject({ success: 2, failed: 1, deleted: own, errors });
    expect(await rows(own)).toEqual(deleted(own));
  });
});
