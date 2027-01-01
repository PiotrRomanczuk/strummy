/** /api/lessons/bulk: who is refused, and which bodies are, before any lesson is touched. */
import '@/tests/helpers/no-log-persist';

import { NextRequest } from 'next/server';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, POST, PUT } from './route';

const HANDLERS = { POST, PUT, DELETE };
const METHODS = ['POST', 'PUT', 'DELETE'] as const;
type Method = (typeof METHODS)[number];

const LISTS: [Method, string, string, string][] = [
  ['POST', 'lessons', 'Lessons array', 'Cannot process more than 100 lessons at once'],
  ['PUT', 'updates', 'Updates array', 'Cannot process more than 100 updates at once'],
  ['DELETE', 'lessonIds', 'Lesson IDs array', 'Cannot delete more than 100 lessons at once'],
];

describeIfRls('/api/lessons/bulk — refusals', () => {
  let fx: TwoTeacherFixture;

  const send = async (method: Method, body: unknown) =>
    readResponse(await HANDLERS[method](apiRequest('/api/lessons/bulk', { method, body })));
  const sendText = async (method: Method, body?: string) =>
    readResponse(
      await HANDLERS[method](
        new NextRequest('http://localhost:3000/api/lessons/bulk', { method, body })
      )
    );
  /** A body that would change lesson A if the caller were let through. */
  const workingBody = (method: Method) => {
    const { id, teacher_id, student_id } = fx.lessonA;
    const lesson = { teacher_id, student_id, scheduled_at: '2031-01-01T10:00:00Z' };
    return {
      POST: { lessons: [lesson] },
      PUT: { updates: [{ id, title: 'changed' }] },
      DELETE: { lessonIds: [id] },
    }[method];
  };
  const lessonsOfA = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('id, title, deleted_at')
      .eq('teacher_id', fx.teacherA.id);
    expect(error).toBeNull();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts are refused before the checks tested here.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each(METHODS)('%s: a signed-out caller (401) and a student (403)', async (method) => {
    const before = await lessonsOfA();
    expect(before).toHaveLength(1);
    actAsAnonymous();
    expect((await send(method, workingBody(method))).status).toBe(401);
    await actAs(fx.studentA1);
    expect(await send(method, workingBody(method))).toEqual({
      status: 403,
      json: { error: 'Forbidden' },
    });
    expect(await lessonsOfA()).toEqual(before);
  });

  it.each(METHODS)('%s: an empty body and one that is not JSON (400, not 500)', async (method) => {
    await actAs(fx.teacherA);
    const refused = { status: 400, json: { error: 'Invalid JSON body' } };
    expect(await sendText(method)).toEqual(refused);
    expect(await sendText(method, '{ not valid json')).toEqual(refused);
    expect(await sendText(method, 'null')).toEqual(refused);
  });

  it.each(LISTS)('%s: no list, an empty one and a too long one', async (method, key, name, max) => {
    await actAs(fx.teacherA);
    const required = {
      status: 400,
      json: { error: `${name} is required and cannot be empty` },
    };
    expect(await send(method, {})).toEqual(required);
    expect(await send(method, { [key]: [] })).toEqual(required);
    expect(await send(method, { [key]: Array(101).fill({}) })).toEqual({
      status: 400,
      json: { error: max },
    });
  });
});
