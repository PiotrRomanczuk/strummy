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
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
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
    await cleanUpAll(fx, [admin, roleless], async () => {
      await deleteApiKeys(
        fx.service,
        Object.values(keys).map((k) => k.id)
      );
      // By the token, not by id: also a song the route should have refused, whose id no test has.
      const { error } = await fx.service.from('songs').delete().like('title', `%${token}%`);
      if (error) throw new Error(`songs cleanup failed: ${error.message}`);
    });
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

  describe('GET /api/external/songs — filters and pages', () => {
    /** 52 songs, a second apart, the last one newest: one page and two songs more. */
    const author = `RLS pages ${token}`;
    /** Their ids, newest first. */
    let newestFirst: string[] = [];

    const ask = async (query: Record<string, string>) =>
      call(
        GET(
          apiRequest(`/api/external/songs?${new URLSearchParams(query)}`, {
            bearer: keys.teacher.key,
          })
        )
      );
    const found = async (query: Record<string, string>) => {
      const { status, json } = await ask(query);
      expect(status).toBe(200);
      return {
        ids: (json.songs as { id: string }[]).map((song) => song.id),
        count: (json.meta as { count: number }).count,
      };
    };

    beforeAll(async () => {
      // Just now: every run deletes test songs older than two hours.
      const start = Date.now() - 60_000;
      const rows = Array.from({ length: 52 }, (_, i) => ({
        title: `RLS ext page ${i} ${token}`,
        author,
        level: i < 3 ? 'advanced' : 'beginner',
        key: i % 2 ? 'Bb' : 'C',
        created_at: new Date(start + i * 1000).toISOString(),
      }));
      const { data, error } = await fx.service.from('songs').insert(rows).select('id, created_at');
      if (error) throw new Error(`seed songs failed: ${error.message}`);
      newestFirst = data
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .map((song) => song.id);
    });
    beforeEach(() => actAsAnonymous());

    it('gives the 50 newest songs when nothing is asked for, and counts them all', async () => {
      const page = await withOnlyRows('songs', newestFirst, () => found({}));
      expect(page).toEqual({ ids: newestFirst.slice(0, 50), count: 52 });
    });

    it('gives the part of the list that limit and offset ask for', async () => {
      const page = await found({ search: author, limit: '10', offset: '20' });
      expect(page).toEqual({ ids: newestFirst.slice(20, 30), count: 52 });
    });

    it('filters by level, by key and by both', async () => {
      // The three oldest are advanced, in C, Bb and C.
      const [third, second, first] = newestFirst.slice(-3);
      const advanced = { search: author, level: 'advanced' };
      expect((await found(advanced)).ids).toEqual([third, second, first]);
      expect((await found({ ...advanced, key: 'Bb' })).ids).toEqual([second]);
      expect((await found({ search: author, key: 'Bb' })).count).toBe(26);
    });

    it('searches the title as well as the author', async () => {
      expect((await found({ search: `ext page 7 ${token}` })).ids).toEqual([newestFirst[44]]);
      expect((await found({ search: author })).count).toBe(52);
    });

    it.each([
      ['level', 'expert', 'beginner'],
      ['key', 'H', 'Bb'],
    ])('answers 400 to a %s we do not have, with those we have', async (name, value, known) => {
      const { status, json } = await ask({ [name]: value });
      expect(status).toBe(400);
      expect(json).toEqual({
        error: `Invalid ${name} "${value}"`,
        allowed: expect.arrayContaining([known]),
      });
    });
  });

  describe('a request the database fails', () => {
    const bearer = () => keys.teacher.key;
    const body = { title: `RLS ext failed ${token}`, author: 'RLS', level: 'beginner', key: 'C' };
    /** What is asked for, the request that fails, what the answer says, and the call. */
    const CALLS: [string, string, string, () => ReturnType<typeof call>][] = [
      [
        'the list',
        'GET',
        'Database query failed',
        () => call(GET(apiRequest('/api/external/songs', { bearer: bearer() }))),
      ],
      [
        'a new song',
        'POST',
        'Failed to create song',
        () => call(POST(apiRequest('/api/external/songs', { bearer: bearer(), body }))),
      ],
    ];

    beforeEach(() => actAsAnonymous());

    it.each(CALLS)(
      '%s: the answer is 500 and says what failed',
      async (_what, method, error, run) => {
        const answer = await withFailingRequest({ method, table: 'songs' }, run);
        expect(answer).toMatchObject({ status: 500, json: { error } });
      }
    );

    // Known fault: the text of the database is sent on next to ours.
    it.failing.each(CALLS)('%s: the answer holds our text only', async (_what, method, _e, run) => {
      const { json } = await withFailingRequest({ method, table: 'songs' }, run);
      expect(JSON.stringify(json)).not.toContain('request failed by the test');
    });
  });

  describe('POST /api/external/songs', () => {
    const body = (label: string) => ({
      title: `RLS ext ${label} ${token}`,
      author: 'RLS',
      level: 'beginner',
      key: 'C',
    });

    it('refuses an anonymous caller (401)', async () => {
      actAsAnonymous();
      const request = apiRequest('/api/external/songs', { body: body('anonymous') });
      expect((await call(POST(request))).status).toBe(401);
    });

    it.each(['title', 'author', 'level', 'key'])(
      'answers 400 and names the field when %s is missing',
      async (field) => {
        actAsAnonymous();
        const sent = { ...body('incomplete'), [field]: undefined };
        const { status, json } = await call(
          POST(apiRequest('/api/external/songs', { bearer: keys.teacher.key, body: sent }))
        );
        expect(status).toBe(400);
        expect(json.error).toBe('Invalid song');
        expect((json.issues as { path: string[] }[]).map((issue) => issue.path)).toEqual([[field]]);
      }
    );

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

    const FULL = {
      ultimate_guitar_link: 'https://tabs.example.com/rls',
      chords: 'Am F C G',
      short_title: 'RLS short',
      youtube_url: 'https://video.example.com/rls',
      gallery_images: ['https://img.example.com/1.png', 'https://img.example.com/2.png'],
    };
    const EMPTY = {
      ultimate_guitar_link: '',
      chords: null,
      short_title: null,
      youtube_url: null,
      gallery_images: null,
    };

    it.each([
      ['every field', FULL, FULL],
      ['the required fields only, the others stay empty', {}, EMPTY],
    ])('a teacher adds a song with %s (201)', async (what, extra, written) => {
      actAsAnonymous();
      const sent = { ...body(`teacher ${what}`), ...extra };
      const { status, json } = await call(
        POST(apiRequest('/api/external/songs', { bearer: keys.teacher.key, body: sent }))
      );
      expect(status).toBe(201);
      expect(json.meta).toEqual({ created: true });
      const { data: row } = await fx.service
        .from('songs')
        .select('*')
        .eq('title', sent.title)
        .single();
      expect(row).toMatchObject({ ...sent, ...written, created_by: fx.teacherA.id });
      expect(json.song).toEqual(row);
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
