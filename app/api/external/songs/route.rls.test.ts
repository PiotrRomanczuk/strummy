/**
 * /api/external/songs and /api/external/songs/[id] on the real database:
 * which role reaches the shared song library through the external API.
 *
 * Every handler runs on the service role (an API-key caller has no Supabase
 * session), so the gate's role check and the hand-written "live rows only"
 * scope are all that stand in for songs_select_active / songs_*_staff.
 * Real route handlers through `withApiAuth`, real `api_keys` rows, real
 * sessions (`actAs`); every write is checked by reading the row back.
 *
 * @see app/api/external/songs/route.ts
 * @see app/api/external/songs/[id]/route.ts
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
import { GET, POST } from './route';
import { DELETE, GET as GET_ONE, PUT } from './[id]/route';

type Seeded = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('/api/external/songs — roles on the shared song library', () => {
  let fx: TwoTeacherFixture;
  let admin: Seeded;
  let roleless: Seeded;
  const keys: Record<'admin' | 'teacher' | 'student' | 'roleless', SeededApiKey> = {} as never;
  let liveSong: string;
  let deletedSong: string;
  let draftSong: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const createdIds: string[] = [];

  const one = (id: string) => ({ params: Promise.resolve({ id }) });
  const call = async (response: Promise<Response>) => readResponse(await response);
  const songRow = async (id: string) => {
    const { data } = await fx.service
      .from('songs')
      .select('title, deleted_at')
      .eq('id', id)
      .maybeSingle();
    return data as { title: string; deleted_at: string | null } | null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `ext-songs-${token}`);
    roleless = await createRlsUser(fx.service, 'student', `ext-songs-none-${token}`, {
      is_student: false,
    });
    for (const user of [fx.teacherA, fx.studentA1, admin, roleless]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    keys.admin = await seedApiKey(fx.service, admin.userId, `ext-songs-admin-${token}`);
    keys.teacher = await seedApiKey(fx.service, fx.teacherA.userId, `ext-songs-t-${token}`);
    keys.student = await seedApiKey(fx.service, fx.studentA1.userId, `ext-songs-s-${token}`);
    keys.roleless = await seedApiKey(fx.service, roleless.userId, `ext-songs-n-${token}`);
    liveSong = await fx.seedSong(`ext-live-${token}`);
    deletedSong = await fx.seedSong(`ext-deleted-${token}`);
    draftSong = await fx.seedSong(`ext-draft-${token}`);
    await updateRow(fx.service, 'songs', draftSong, { is_draft: true });
    await updateRow(fx.service, 'songs', deletedSong, { deleted_at: new Date().toISOString() });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (createdIds.length > 0) await fx.service.from('songs').delete().in('id', createdIds);
    await deleteApiKeys(
      fx.service,
      Object.values(keys).map((k) => k.id)
    );
    for (const user of [admin, roleless].filter(Boolean)) {
      await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx.cleanup();
  });

  describe('GET /api/external/songs', () => {
    const list = (bearer?: string) =>
      call(GET(apiRequest(`/api/external/songs?search=${token}&limit=100`, { bearer })));
    const titles = (json: Record<string, unknown>) =>
      ((json.songs as { id: string }[]) ?? []).map((s) => s.id);

    it('refuses an anonymous caller (401)', async () => {
      actAsAnonymous();
      expect((await list()).status).toBe(401);
    });

    it('refuses a profile with no role (403)', async () => {
      actAsAnonymous();
      expect((await list(keys.roleless.key)).status).toBe(403);
    });

    it.each(['admin', 'teacher', 'student'] as const)(
      '%s reads live songs only, deleted ones never',
      async (role) => {
        actAsAnonymous();
        const { status, json } = await list(keys[role].key);
        expect(status).toBe(200);
        expect(titles(json)).toContain(liveSong);
        expect(titles(json)).not.toContain(deletedSong);
      }
    );

    it('a student gets no drafts; staff do', async () => {
      actAsAnonymous();
      expect(titles((await list(keys.student.key)).json)).not.toContain(draftSong);
      expect(titles((await list(keys.teacher.key)).json)).toContain(draftSong);
      expect(titles((await list(keys.admin.key)).json)).toContain(draftSong);
    });

    it('a cookie session reads the same list', async () => {
      await actAs(fx.studentA1);
      const { status, json } = await list();
      expect(status).toBe(200);
      expect(titles(json)).toContain(liveSong);
    });
  });

  describe('POST /api/external/songs', () => {
    const body = (label: string) => ({
      title: `RLS ext ${label} ${token}`,
      author: 'RLS',
      level: 'beginner',
      key: 'C',
    });

    it('a student cannot add a song (403) and nothing is written', async () => {
      actAsAnonymous();
      const res = await call(
        POST(apiRequest('/api/external/songs', { bearer: keys.student.key, body: body('student') }))
      );
      expect(res.status).toBe(403);
      const { count } = await fx.service
        .from('songs')
        .select('id', { count: 'exact', head: true })
        .eq('title', body('student').title);
      expect(count).toBe(0);
    });

    it('a teacher adds a song (201)', async () => {
      actAsAnonymous();
      const res = await call(
        POST(apiRequest('/api/external/songs', { bearer: keys.teacher.key, body: body('teacher') }))
      );
      expect(res.status).toBe(201);
      const id = (res.json.song as { id: string }).id;
      createdIds.push(id);
      expect((await songRow(id))?.title).toBe(body('teacher').title);
    });
  });

  describe('GET /api/external/songs/[id]', () => {
    const getOne = (id: string, bearer?: string) =>
      call(GET_ONE(apiRequest(`/api/external/songs/${id}`, { bearer }), one(id)));

    it('a draft is not found for a student and is served to a teacher', async () => {
      actAsAnonymous();
      expect((await getOne(draftSong, keys.student.key)).status).toBe(404);
      expect((await getOne(draftSong, keys.teacher.key)).status).toBe(200);
    });

    it('refuses anonymous (401) and a roleless profile (403)', async () => {
      actAsAnonymous();
      expect((await getOne(liveSong)).status).toBe(401);
      expect((await getOne(liveSong, keys.roleless.key)).status).toBe(403);
    });

    it('a student reads a live song but not a deleted one (404)', async () => {
      actAsAnonymous();
      const live = await getOne(liveSong, keys.student.key);
      expect(live.status).toBe(200);
      expect((live.json.song as { id: string }).id).toBe(liveSong);
      expect((await getOne(deletedSong, keys.student.key)).status).toBe(404);
      expect((await getOne(deletedSong, keys.teacher.key)).status).toBe(404);
    });

    it('an admin reaches a deleted song, like songs_select_active allows', async () => {
      actAsAnonymous();
      expect((await getOne(deletedSong, keys.admin.key)).status).toBe(200);
    });

    it('rejects a malformed id (400)', async () => {
      actAsAnonymous();
      expect((await getOne('not-a-uuid', keys.teacher.key)).status).toBe(400);
    });
  });

  describe('PUT /api/external/songs/[id]', () => {
    const put = (id: string, bearer: string, payload: unknown) =>
      call(
        PUT(
          apiRequest(`/api/external/songs/${id}`, { method: 'PUT', bearer, body: payload }),
          one(id)
        )
      );

    it('a student cannot edit a song (403) and the row is unchanged', async () => {
      actAsAnonymous();
      const before = await songRow(liveSong);
      expect((await put(liveSong, keys.student.key, { title: `x ${token}` })).status).toBe(403);
      expect((await songRow(liveSong))?.title).toBe(before?.title);
    });

    it('a teacher edits a live song (200)', async () => {
      actAsAnonymous();
      const title = `RLS ext edited ${token}`;
      const res = await put(liveSong, keys.teacher.key, { title });
      expect(res.status).toBe(200);
      expect((await songRow(liveSong))?.title).toBe(title);
    });

    it("a teacher's key does not change or delete another author's song (403, 409)", async () => {
      const foreign = await fx.seedSong(`ext-foreign-${token}`, fx.teacherB.id);
      const before = await songRow(foreign);
      actAsAnonymous();
      const path = `/api/external/songs/${foreign}`;
      const bearer = keys.teacher.key;
      const edited = await call(
        PUT(apiRequest(path, { method: 'PUT', bearer, body: { title: 'x' } }), one(foreign))
      );
      const removed = await call(
        DELETE(apiRequest(path, { method: 'DELETE', bearer }), one(foreign))
      );
      expect([edited.status, removed.status]).toEqual([403, 409]);
      expect(await songRow(foreign)).toEqual(before);
    });

    it('nobody edits a deleted song (404), and a bad body is 400', async () => {
      actAsAnonymous();
      expect((await put(deletedSong, keys.admin.key, { title: `y ${token}` })).status).toBe(404);
      expect((await put(liveSong, keys.teacher.key, { level: 'nope' })).status).toBe(400);
      expect((await put(liveSong, keys.teacher.key, {})).status).toBe(400);
    });
  });

  describe('DELETE /api/external/songs/[id]', () => {
    const del = (id: string, bearer: string) =>
      call(DELETE(apiRequest(`/api/external/songs/${id}`, { method: 'DELETE', bearer }), one(id)));

    it('a student cannot delete a song (403) and it stays live', async () => {
      actAsAnonymous();
      expect((await del(liveSong, keys.student.key)).status).toBe(403);
      expect((await songRow(liveSong))?.deleted_at).toBeNull();
    });

    it('a deleted or unknown song is 404', async () => {
      actAsAnonymous();
      expect((await del(deletedSong, keys.teacher.key)).status).toBe(404);
    });

    it('a teacher soft-deletes a live song (200)', async () => {
      actAsAnonymous();
      const res = await del(liveSong, keys.teacher.key);
      expect(res.status).toBe(200);
      expect((await songRow(liveSong))?.deleted_at).not.toBeNull();
    });
  });
});
