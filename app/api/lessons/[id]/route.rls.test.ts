/**
 * /api/lessons/[id] on the real database: one lesson is read by its teacher and
 * its student, and changed or deleted by its teacher only.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, GET, PUT } from './route';

const NOT_FOUND = { status: 404, json: { error: 'Lesson not found' } };
const PEOPLE = ['teacherA', 'teacherB', 'studentA1', 'studentB1'] as const;

describeIfRls('/api/lessons/[id] on the real database', () => {
  let fx: TwoTeacherFixture;

  // Every call is about teacher A's lesson with student A1.
  const call = (method: 'GET' | 'PUT' | 'DELETE', body?: unknown) => {
    const id = fx.lessonA.id;
    const request = apiRequest(`/api/lessons/${id}`, { method, body });
    return { GET, PUT, DELETE }[method](request, { params: Promise.resolve({ id }) });
  };
  const lessonRow = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('title, notes, status, deleted_at')
      .eq('id', fx.lessonA.id)
      .single();
    expect(error).toBeNull();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts are refused before any ownership check; these must reach it.
    for (const who of PEOPLE) {
      await updateRow(fx.service, 'profiles', fx[who].id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('refuses a signed-out caller on every method (401), the lesson is unchanged', async () => {
    const before = await lessonRow();
    actAsAnonymous();
    expect((await call('GET')).status).toBe(401);
    expect((await call('PUT', { title: 'anonymous' })).status).toBe(401);
    expect((await call('DELETE')).status).toBe(401);
    expect(await lessonRow()).toEqual(before);
  });

  it.each(['teacherA', 'studentA1'] as const)('%s reads the lesson', async (who) => {
    await actAs(fx[who]);
    const { status, json } = await readResponse(await call('GET'));
    expect(status).toBe(200);
    expect(json).toMatchObject({
      id: fx.lessonA.id,
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
    });
  });

  it.each(['teacherB', 'studentB1'] as const)('%s does not find the lesson', async (who) => {
    await actAs(fx[who]);
    expect(await readResponse(await call('GET'))).toEqual(NOT_FOUND);
  });

  it('another teacher neither changes nor deletes the lesson (404)', async () => {
    const before = await lessonRow();
    await actAs(fx.teacherB);
    expect(await readResponse(await call('PUT', { title: 'taken over' }))).toEqual(NOT_FOUND);
    expect(await readResponse(await call('DELETE'))).toEqual(NOT_FOUND);
    expect(await lessonRow()).toEqual(before);
  });

  it('the student of the lesson neither changes nor deletes it (403)', async () => {
    const before = await lessonRow();
    await actAs(fx.studentA1);
    expect(await readResponse(await call('PUT', { title: 'by student' }))).toEqual({
      status: 403,
      json: { error: 'Only admins and teachers can update lessons' },
    });
    expect(await readResponse(await call('DELETE'))).toEqual({
      status: 403,
      json: { error: 'Only admins and teachers can delete lessons' },
    });
    expect(await lessonRow()).toEqual(before);
  });

  it('its teacher changes the fields sent and keeps the rest', async () => {
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { notes: 'kept' });
    await actAs(fx.teacherA);
    const { status, json } = await readResponse(await call('PUT', { title: 'New title' }));
    expect({ status, title: json.title }).toEqual({ status: 200, title: 'New title' });
    expect(await lessonRow()).toEqual({
      title: 'New title',
      notes: 'kept',
      status: 'SCHEDULED',
      deleted_at: null,
    });
  });

  // Last: it takes the lesson away.
  it('its teacher deletes it: the row stays, marked as deleted, and cannot be changed or deleted again', async () => {
    await actAs(fx.teacherA);
    expect(await readResponse(await call('DELETE'))).toEqual({
      status: 200,
      json: { success: true },
    });
    expect((await lessonRow())?.deleted_at).toEqual(expect.any(String));
    expect(await readResponse(await call('PUT', { title: 'after' }))).toEqual(NOT_FOUND);
    expect(await readResponse(await call('DELETE'))).toEqual(NOT_FOUND);
  });
});
