/**
 * /api/lessons/songs/[id] on the real database: a teacher changes the stage of a
 * song on their own lesson or takes it off, an admin on any; nobody else does. The
 * real auth wrapper under real sessions; every outcome is read back with the service role.
 *
 * @see app/api/lessons/songs/[id]/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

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
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { DELETE, GET, PUT } from './route';

describeIfRls('/api/lessons/songs/[id] on the real database', () => {
  let fx: TwoTeacherFixture;
  /** Only an admin: neither a teacher nor a student. */
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let songId: string;
  /** The song on teacher A's lesson, new for every test. */
  let id: string;

  const call = async (method: 'GET' | 'PUT' | 'DELETE', body?: unknown, target = id) => {
    const request = apiRequest(`/api/lessons/songs/${target}`, { method, body });
    const handler = { GET, PUT, DELETE }[method];
    return readResponse(await handler(request, { params: Promise.resolve({ id: target }) }));
  };
  /** The row's stage, or null when the song is off the lesson. */
  const stage = async () => {
    const { data, error } = await fx.service.from('lesson_songs').select('status').eq('id', id);
    if (error) throw new Error(`lesson_songs read failed: ${error.message}`);
    return data[0]?.status ?? null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, and those may not change anything.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `lesson-song-${Date.now()}`, {
      is_development: false,
    });
    songId = await fx.seedSong('lesson-song-route');
  }, 60_000);

  // The fixture takes its lessons with it, and they their songs.
  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin]);
  });

  beforeEach(async () => {
    const row = { lesson_id: fx.lessonA.id, song_id: songId, status: 'started' };
    id = await seedRow(fx.service, 'lesson_songs', row);
  });
  afterEach(async () => {
    const { error } = await fx.service.from('lesson_songs').delete().eq('id', id);
    if (error) throw new Error(`lesson_songs delete failed: ${error.message}`);
  });

  it.each([
    ['song_status, the documented key', { song_status: 'slow_tempo' }, 'slow_tempo'],
    ["status, the column's name", { status: 'mastered' }, 'mastered'],
  ])('PUT: its teacher saves the stage sent as %s', async (_key, body, saved) => {
    await actAs(fx.teacherA);
    const { status, json } = await call('PUT', body);
    expect(status).toBe(200);
    expect(json).toMatchObject({ id, status: saved, song_id: songId });
    expect(await stage()).toBe(saved);
  });

  it.each([
    ['a missing', {}],
    ['an unknown', { song_status: 'done' }],
  ])('PUT: answers 400 to %s stage and keeps the saved one', async (_what, body) => {
    await actAs(fx.teacherA);
    const { status, json } = await call('PUT', body);
    expect({ status, error: json.error }).toEqual({ status: 400, error: 'Invalid song status' });
    expect(await stage()).toBe('started');
  });

  it("another teacher cannot read or change the song of this teacher's lesson (404)", async () => {
    await actAs(fx.teacherB);
    expect((await call('GET')).status).toBe(404);
    expect((await call('PUT', { song_status: 'mastered' })).status).toBe(404);
    expect(await stage()).toBe('started');
  });

  it('the student of the lesson reads the song but cannot change it or take it off (403)', async () => {
    await actAs(fx.studentA1);
    expect(await call('GET')).toMatchObject({ status: 200, json: { id, status: 'started' } });
    expect((await call('PUT', { song_status: 'mastered' })).status).toBe(403);
    expect((await call('DELETE')).status).toBe(403);
    expect(await stage()).toBe('started');
  });

  it('a signed-out caller gets 401 on every method', async () => {
    actAsAnonymous();
    expect((await call('GET')).status).toBe(401);
    expect((await call('PUT', { song_status: 'mastered' })).status).toBe(401);
    expect((await call('DELETE')).status).toBe(401);
    expect(await stage()).toBe('started');
  });

  it('DELETE: its teacher takes the song off the lesson; another teacher does not', async () => {
    await actAs(fx.teacherB);
    await call('DELETE');
    expect(await stage()).toBe('started');

    await actAs(fx.teacherA);
    expect(await call('DELETE')).toEqual({ status: 200, json: { success: true } });
    expect(await stage()).toBeNull();
  });

  it("an admin changes the stage of the song on a teacher's lesson and takes it off", async () => {
    await actAs(admin!);
    expect((await call('PUT', { song_status: 'mastered' })).status).toBe(200);
    expect(await stage()).toBe('mastered');
    expect(await call('DELETE')).toEqual({ status: 200, json: { success: true } });
    expect(await stage()).toBeNull();
  });

  // Known fault: a delete that reaches no row is no error, so the route answers success.
  // Drop `.failing` once the route looks at what it deleted.
  it.failing('DELETE: answers 404 when there is no such song on a lesson', async () => {
    await actAs(fx.teacherA);
    expect((await call('DELETE', undefined, randomUUID())).status).toBe(404);
  });
});
