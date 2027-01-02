/**
 * GET / POST / PUT / DELETE `/api/song` on the real database. The route reads and writes with the service role, so
 * no policy stands behind it: what keeps a student from writing, and from reading a draft, is the route's own code.
 *
 * Every refusal is checked by reading the row back with the service role.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { DELETE, GET, POST, PUT } from './route';

type SongRow = Record<string, unknown> & { id: string; title: string };
type ListAnswer = { songs: SongRow[]; pagination: Record<string, number> };
type DeleteAnswer = { success?: boolean; error?: string; cascadeInfo?: Record<string, number> };

const token = `api-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const titleOf = (label: string) => rlsSongTitle(`${token} ${label}`);

describeIfRls('/api/song — the route checks what RLS cannot', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  const song = { alpha: '', beta: '', draft: '', deleted: '' };

  const list = async (query = '') =>
    readResponse<ListAnswer>(await GET(apiRequest(`/api/song?search=${token}${query}`)));
  const post = async (body: unknown) =>
    readResponse<SongRow>(await POST(apiRequest('/api/song', { method: 'POST', body })));
  const put = async (id: string, body: unknown) =>
    readResponse<SongRow>(await PUT(apiRequest(`/api/song?id=${id}`, { method: 'PUT', body })));
  const remove = async (id: string) =>
    readResponse<DeleteAnswer>(
      await DELETE(apiRequest(`/api/song?id=${id}`, { method: 'DELETE' }))
    );

  const rowsTitled = async (title: string) => {
    const { data, error } = await fx.service.from('songs').select('*').eq('title', title);
    if (error) throw new Error(`read songs failed: ${error.message}`);
    return data as SongRow[];
  };
  const rowOf = async (id: string) => {
    const { data } = await fx.service.from('songs').select('*').eq('id', id).single();
    return data as SongRow;
  };
  const titles = (answer: { json: ListAnswer }) => answer.json.songs.map((row) => row.title);
  const input = (label: string, over: Record<string, unknown> = {}) => ({
    title: titleOf(label),
    author: 'Zespół Żółć',
    level: 'beginner',
    key: 'Am',
    ...over,
  });

  /** A stored song that teacher A added. */
  const mine = (label: string) => ({ ...input(label), created_by: fx.teacherA.id });

  /** Who may not write, and what the route answers. Teacher B stays a demo account. */
  const REFUSED: [who: string, status: number, act: () => Promise<void> | void][] = [
    ['a visitor', 401, () => actAsAnonymous()],
    ['a student', 403, () => actAs(fx.studentA1)],
    ['a demo teacher', 403, () => actAs(fx.teacherB)],
  ];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', token, { is_development: false });
    // Added in an order that is neither the alphabet nor the order of these inserts. Minutes ago, not a fixed day:
    // every run first sweeps test songs older than two hours, also those of a run still going.
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const seeded: [keyof typeof song, Record<string, unknown>][] = [
      ['alpha', { level: 'beginner', key: 'C', created_at: minutesAgo(3) }],
      ['beta', { level: 'advanced', key: 'Am', created_at: minutesAgo(1) }],
      ['draft', { is_draft: true, created_at: minutesAgo(2) }],
      ['deleted', { deleted_at: new Date().toISOString() }],
    ];
    for (const [label, values] of seeded) {
      const values_ = { title: titleOf(label), author: 'RLS', ...values };
      song[label] = await seedRow(fx.service, 'songs', values_);
    }
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const songs = await fx.service.from('songs').delete().like('title', `%${token}%`);
    const account = admin && (await fx.service.auth.admin.deleteUser(admin.userId));
    await fx.cleanup();
    if (songs.error) throw new Error(`songs cleanup failed: ${songs.error.message}`);
    if (account?.error) throw new Error(`admin cleanup failed: ${account.error.message}`);
  });

  describe('GET', () => {
    it('refuses a visitor', async () => {
      actAsAnonymous();
      expect((await list()).status).toBe(401);
    });

    it('gives a student the published songs only: no draft, no deleted song', async () => {
      await actAs(fx.studentA1);
      const answer = await list('&sortBy=title&sortOrder=asc');

      expect(answer.status).toBe(200);
      expect(titles(answer)).toEqual([titleOf('alpha'), titleOf('beta')]);
      expect(answer.json.pagination).toEqual({ page: 1, limit: 50, total: 2, totalPages: 1 });
    });

    it('gives a teacher the drafts too, and still no deleted song', async () => {
      await actAs(fx.teacherA);
      const answer = await list('&sortBy=title&sortOrder=asc');

      expect(titles(answer)).toEqual([titleOf('alpha'), titleOf('beta'), titleOf('draft')]);
    });

    it('filters by level and key, and pages through the sorted list', async () => {
      await actAs(fx.teacherA);

      expect(titles(await list('&level=advanced'))).toEqual([titleOf('beta')]);
      expect(titles(await list('&key=C'))).toEqual([titleOf('alpha')]);
      expect(titles(await list('&level=advanced&key=C'))).toEqual([]);

      const second = await list('&sortBy=title&sortOrder=asc&limit=1&page=2');
      expect(titles(second)).toEqual([titleOf('beta')]);
      expect(second.json.pagination).toEqual({ page: 2, limit: 1, total: 3, totalPages: 3 });
    });

    it('sorts by a column it does not offer as if none was asked for: newest first', async () => {
      await actAs(fx.teacherA);
      const answer = await list('&sortBy=no_such_column');

      expect(answer.status).toBe(200);
      expect(titles(answer)).toEqual([titleOf('beta'), titleOf('draft'), titleOf('alpha')]);
    });
  });

  describe('POST', () => {
    it.each(REFUSED)('refuses %s and adds nothing', async (who, status, act) => {
      await act();
      const body = input(`refused-${who}`);

      expect((await post(body)).status).toBe(status);
      expect(await rowsTitled(body.title)).toEqual([]);
    });

    it('a teacher adds a song and the row holds what was sent', async () => {
      await actAs(fx.teacherA);
      const body = input('created', {
        capo_fret: 20,
        tempo: 300,
        time_signature: 16,
        release_year: 2100,
        youtube_url: 'https://youtu.be/abc?t=1',
        spotify_link_url: '',
        chords: 'Am, F, C, G',
      });

      const { status, json } = await post(body);

      expect(status).toBe(201);
      const [row, ...others] = await rowsTitled(body.title);
      expect(others).toEqual([]);
      expect(row).toMatchObject({ ...body, spotify_link_url: null, id: json.id, is_draft: false });
      expect(row.created_by).toBe(fx.teacherA.id);
    });

    it('a draft needs a title and nothing else', async () => {
      await actAs(fx.teacherA);
      const title = titleOf('new-draft');

      expect((await post({ title, is_draft: true })).status).toBe(201);
      expect(await rowsTitled(title)).toEqual([
        expect.objectContaining({ is_draft: true, author: null, level: null }),
      ]);
    });

    it.each([
      ['no author', { author: '' }],
      ['an unknown level', { level: 'expert' }],
      ['a key we do not have', { key: 'H' }],
      ['a link that is not a link', { youtube_url: 'youtube' }],
      ['a capo above the 20th fret', { capo_fret: 21 }],
    ])('answers 422 to %s and adds nothing', async (what, over) => {
      await actAs(fx.teacherA);
      const body = input(`invalid ${what}`, over);

      expect((await post(body)).status).toBe(422);
      expect(await rowsTitled(body.title)).toEqual([]);
    });
  });

  describe('PUT', () => {
    it.each(REFUSED)('refuses %s and the song stays as it was', async (_who, status, act) => {
      const before = await rowOf(song.alpha);
      await act();

      expect((await put(song.alpha, input('taken over'))).status).toBe(status);
      expect(await rowOf(song.alpha)).toEqual(before);
    });

    // Only the role stands in the way here: the author rule would let this account through.
    it('refuses a student even the song they are the author of', async () => {
      const id = await seedRow(fx.service, 'songs', {
        ...input('by a student'),
        created_by: fx.studentA1.id,
      });
      const before = await rowOf(id);
      await actAs(fx.studentA1);

      expect(await put(id, input('taken over'))).toEqual({
        status: 403,
        json: { error: 'Forbidden: Only teachers and admins can update songs' },
      });
      expect(await rowOf(id)).toEqual(before);
    });

    it('a teacher changes the song; what was not sent stays', async () => {
      const id = await seedRow(fx.service, 'songs', {
        ...mine('to edit'),
        chords: 'Am, F',
        recorded_at: '2026-01-02T03:04:05+00:00',
      });
      const before = await rowOf(id);
      await actAs(fx.teacherA);

      const body = input('edited', { level: 'advanced', key: 'F#m' });
      expect((await put(id, body)).status).toBe(200);

      const { updated_at, search_vector, ...after } = await rowOf(id);
      expect(after).toEqual({
        ...before,
        ...body,
        updated_at: undefined,
        search_vector: undefined,
      });
      expect(Date.parse(String(updated_at))).toBeGreaterThan(Date.parse(String(before.updated_at)));
      expect(search_vector).not.toEqual(before.search_vector);
    });

    const draftOf = (label: string) =>
      seedRow(fx.service, 'songs', {
        title: titleOf(label),
        is_draft: true,
        created_by: fx.teacherA.id,
      });

    it('a draft is changed with a title only; a song that is no draft needs every field', async () => {
      const id = await draftOf('idea');
      await actAs(fx.teacherA);

      const title = titleOf('better idea');
      expect((await put(id, { title, is_draft: true })).status).toBe(200);
      expect((await put(id, { title: titleOf('too early'), is_draft: false })).status).toBe(422);
      expect(await rowOf(id)).toMatchObject({ title, is_draft: true, level: null });
    });

    // Known fault: the other fields are saved, `is_draft: false` is dropped, and the answer is 200.
    it.failing('a draft sent with every field and `is_draft: false` is published', async () => {
      const id = await draftOf('ready');
      await actAs(fx.teacherA);

      expect((await put(id, input('published', { is_draft: false }))).status).toBe(200);
      expect((await rowOf(id)).is_draft).toBe(false);
    });

    it('an admin changes and deletes a song that nobody is the author of', async () => {
      const id = await seedRow(fx.service, 'songs', input('old song'));
      await actAs(admin!);

      const body = input('old song, corrected');
      expect((await put(id, body)).status).toBe(200);
      expect(await rowOf(id)).toMatchObject({ ...body, created_by: null, deleted_at: null });
      expect((await remove(id)).status).toBe(200);
      expect((await rowOf(id)).deleted_at).not.toBeNull();
    });

    // `alpha` has no author: only an admin changes it.
    it('does not let a teacher change or delete a song that is not theirs', async () => {
      const before = await rowOf(song.alpha);
      await actAs(fx.teacherA);

      expect((await put(song.alpha, input('taken over'))).status).toBe(403);
      const refused = await remove(song.alpha);
      expect(refused.status).toBe(400);
      expect(refused.json.error).toMatch(/Only the teacher who added the song/);
      expect(await rowOf(song.alpha)).toEqual(before);
    });

    it('answers 404 to a song that is in the bin', async () => {
      await actAs(fx.teacherA);
      expect((await put(song.deleted, input('back'))).status).toBe(404);
    });

    it('answers 400 to an id that is not an id', async () => {
      await actAs(fx.teacherA);
      expect((await put('nope', input('x'))).status).toBe(400);
    });
  });

  describe('DELETE', () => {
    it.each(REFUSED)('refuses %s and the song stays', async (_who, status, act) => {
      await act();

      expect((await remove(song.beta)).status).toBe(status);
      expect((await rowOf(song.beta)).deleted_at).toBeNull();
    });

    it('a teacher moves a song to the bin and is told what went with it', async () => {
      const id = await seedRow(fx.service, 'songs', mine('to delete'));
      // Two lessons of one student: two lesson songs, one song in the repertoire.
      for (const day of ['15', '22']) {
        const lesson = await seedRow(fx.service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          title: 'RLS finished lesson',
          scheduled_at: `2026-01-${day}T10:00:00Z`,
          status: 'COMPLETED',
        });
        await seedRow(fx.service, 'lesson_songs', { lesson_id: lesson, song_id: id });
      }
      await actAs(fx.teacherA);

      const { status, json } = await remove(id);

      expect(status).toBe(200);
      expect(json).toEqual({
        success: true,
        cascadeInfo: { lessonSongsDeleted: 2, userFavoritesDeleted: 1 },
      });
      expect((await rowOf(id)).deleted_at).not.toBeNull();
    });

    it('a song in a scheduled lesson stays, with a reason', async () => {
      const id = await seedRow(fx.service, 'songs', mine('in a lesson'));
      await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id: id });
      await actAs(fx.teacherA);

      const { status, json } = await remove(id);

      expect(status).toBe(400);
      expect(json.error).toMatch(/active lesson/);
      expect((await rowOf(id)).deleted_at).toBeNull();
    });
  });

  describe('a request the database fails', () => {
    let own = '';
    /** What is asked for, the request that fails on the way, and the call. */
    const CALLS: [what: string, method: string, call: () => Promise<{ json: unknown }>][] = [
      ['the list', 'GET', () => list()],
      ['a new song', 'POST', () => post(input('not saved'))],
      ['a changed song', 'PATCH', () => put(own, input('not saved'))],
    ];

    beforeAll(async () => {
      own = await seedRow(fx.service, 'songs', mine('not to change'));
    });
    beforeEach(() => actAs(fx.teacherA));

    it.each(CALLS)('%s: the answer is 500', async (_what, method, call) => {
      expect(await withFailingRequest({ method, table: 'songs' }, call)).toEqual({
        status: 500,
        json: { error: expect.any(String) },
      });
    });

    it('a deleted song: the answer is 500 with a fixed text, and the song stays', async () => {
      const request = { method: 'POST', table: 'rpc/soft_delete_song_with_cascade' };
      expect(await withFailingRequest(request, () => remove(own))).toEqual({
        status: 500,
        json: { error: 'An unexpected error occurred' },
      });
      expect((await rowOf(own)).deleted_at).toBeNull();
    });

    // No unique index on songs says this today; the answer is ready for the day one does.
    it('a new song the database calls a duplicate: the answer is 409', async () => {
      const request = { method: 'POST', table: 'songs', code: '23505' };
      expect(await withFailingRequest(request, () => post(input('not saved')))).toEqual({
        status: 409,
        json: { error: 'A song with this title and author already exists' },
      });
    });

    // Known fault: the text of the database is sent on; a failed delete has a fixed one.
    it.failing.each(CALLS)('%s: the text is a fixed one', async (_what, method, call) => {
      const { json } = await withFailingRequest({ method, table: 'songs' }, call);
      // Anywhere in the answer: words of our own around it do not make it a fixed text.
      expect(JSON.stringify(json)).not.toContain('request failed by the test');
    });
  });
});
