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

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts are stopped by the mutation guard before the insert.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
  }, 60_000);

  // Every lesson here belongs to a fixture teacher and goes with the account.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('creates the lessons of a teacher with their length and format', async () => {
    await actAs(fx.teacherA);
    const lesson = newLesson(fx.studentA1.id);
    const { status, json } = await send('POST', { lessons: [lesson, lesson] });

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 2,
      failed: 0,
    });
    const { data } = await fx.service
      .from('lessons')
      .select('duration_minutes, format, status')
      .in(
        'id',
        json.created.map((row) => row.id)
      );
    const saved = { duration_minutes: 45, format: 'video', status: 'SCHEDULED' };
    expect(data).toEqual([saved, saved]);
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
    const own = await seedLesson();
    const [foreignBefore] = await rows([fx.lessonB.id]);
    await actAs(fx.teacherA);
    const { status, json } = await send('PUT', {
      updates: [
        { id: own, title: 'after' },
        { id: fx.lessonB.id, title: 'after' },
        { title: 'no id' },
        { id: own, duration_minutes: 5 },
      ],
    });

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 1,
      failed: 3,
    });
    expect(json.updated.map((row) => row.id)).toEqual([own]);
    expect(json.errors[1].error).toBe('Lesson ID is required');
    expect(json.errors[2].error).toBe('Validation failed');
    expect(await rows([own, fx.lessonB.id])).toEqual([
      { id: own, title: 'after', deleted_at: null },
      foreignBefore,
    ]);
  });

  it("deletes the teacher's own lessons softly and leaves another teacher's", async () => {
    const own = [await seedLesson(), await seedLesson()];
    await actAs(fx.teacherA);
    const { status, json } = await send('DELETE', { lessonIds: [...own, fx.lessonB.id] });

    expect(status).toBe(200);
    expect(json.deleted).toEqual(expect.arrayContaining(own));
    const [first, second, foreign] = await rows([...own, fx.lessonB.id]);
    expect(first?.deleted_at).toEqual(expect.any(String));
    expect(second?.deleted_at).toEqual(expect.any(String));
    expect(foreign?.deleted_at).toBeNull();
  });

  it('reports an id the database refuses as failed, not deleted, and goes on', async () => {
    const own = await seedLesson();
    await actAs(fx.teacherA);
    const { json } = await send('DELETE', { lessonIds: ['not-a-uuid', own] });
    const errors = [{ index: 0, lessonId: 'not-a-uuid' }];
    expect(json).toMatchObject({ success: 1, failed: 1, deleted: [own], errors });
    expect((await rows([own]))[0]?.deleted_at).toEqual(expect.any(String));
  });
});
