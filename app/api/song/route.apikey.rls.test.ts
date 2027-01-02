/**
 * `/api/song` called with an API key on the real database: no session cookie,
 * a real `api_keys` row. The route opts in to keys per method, so each method
 * is called with one. What the route answers to a session: route.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsSongTitle,
} from '@/lib/testing/rls';
import { apiRequest, deleteApiKeys, readResponse, seedApiKey } from '@/lib/testing/rls/api-request';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { SongInputSchema } from '@/schemas/SongSchema';
import { DELETE, GET, POST, PUT } from './route';

type Answer = { id?: string; error?: string; success?: boolean; songs?: { id: string }[] };
type Who = 'teacher' | 'admin' | 'student' | 'demo' | 'inactive';

const token = `key-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
/** Every song this suite sends names it: how the suite finds and deletes them, whoever owns them. */
const AUTHOR = `RLS ${token}`;
/** What a song can be sent with besides the four fields of `input`. */
const DETAILS = {
  chords: 'Em G D A',
  tempo: 128,
  capo_fret: 2,
  strumming_pattern: 'DDUUDU',
  category: 'rock',
  time_signature: 4,
  duration_ms: 258000,
  release_year: 1995,
  short_title: 'Wall',
  notes: 'Great for beginners',
  lyrics_with_chords: '[Em]Na na [G]na',
  ultimate_guitar_link: 'https://ultimate-guitar.com/tabs/123',
  youtube_url: 'https://www.youtube.com/watch?v=abc',
  spotify_link_url: 'https://open.spotify.com/track/abc',
  tiktok_short_url: 'https://vm.tiktok.com/abc',
  cover_image_url: 'https://example.com/cover.jpg',
  gallery_images: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
  audio_files: { backing: 'https://example.com/backing.mp3' },
};

describeIfRls('/api/song with an API key', () => {
  const service = createServiceClient();
  const userIds: string[] = [];
  const keyIds: string[] = [];
  const profile = {} as Record<Who, string>;
  const key = {} as Record<Who, string>;

  const input = (label: string, over: Record<string, unknown> = {}) => ({
    title: rlsSongTitle(`${token} ${label}`),
    author: AUTHOR,
    level: 'beginner',
    key: 'Am',
    ...over,
  });
  const post = async (bearer: string, body: unknown) =>
    readResponse<Answer>(await POST(apiRequest('/api/song', { bearer, body })));
  const songsBy = async (column: 'title' | 'author', value: string) => {
    const { data, error } = await service.from('songs').select('*').eq(column, value);
    if (error) throw new Error(`read songs failed: ${error.message}`);
    return data;
  };

  beforeAll(async () => {
    actAsAnonymous();
    for (const who of ['teacher', 'admin', 'student', 'demo', 'inactive'] as const) {
      const role = who === 'demo' || who === 'inactive' ? 'teacher' : who;
      const user = await createRlsUser(service, role, token, {
        is_development: who === 'demo',
        is_active: who !== 'inactive',
      });
      userIds.push(user.userId);
      profile[who] = user.id;
      const seeded = await seedApiKey(service, user.userId, `${token}-${who}`);
      keyIds.push(seeded.id);
      key[who] = seeded.key;
    }
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    const { error } = await service.from('songs').delete().like('author', `${AUTHOR}%`);
    if (error) failures.push(`songs: ${error.message}`);
    await deleteApiKeys(service, keyIds).catch((e: Error) => failures.push(e.message));
    for (const userId of userIds) {
      const removed = await service.auth.admin.deleteUser(userId);
      if (removed.error) failures.push(`account: ${removed.error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each(['teacher', 'admin'] as const)(
    'the key of a %s adds a song, with every field and its owner as the author, and gets it back',
    async (who) => {
      const body = input(`added by ${who}`, DETAILS);
      expect(Object.keys(body).sort()).toEqual(Object.keys(SongInputSchema.shape).sort());

      const { status, json } = await post(key[who], body);

      expect(status).toBe(201);
      expect(json).toMatchObject({ ...body, created_by: profile[who] });
      expect(await songsBy('title', body.title)).toEqual([json]);
    }
  );

  it.each([
    ['of a student', () => key.student, 403, /Only teachers and admins/],
    ['of a demo account', () => key.demo, 403, new RegExp(TEST_ACCOUNT_MUTATION_ERROR)],
    ['of a deactivated account', () => key.inactive, 401, /^Unauthorized$/],
    ['nobody was given', () => 'gcrm_unknown', 401, /./],
  ])('a key %s adds nothing', async (what, bearer, status, error) => {
    const body = input(`refused ${what}`);
    const answer = await post(bearer(), body);
    expect(answer.status).toBe(status);
    expect(answer.json.error).toMatch(error);
    expect(await songsBy('title', body.title)).toEqual([]);
  });

  // Known fault: nothing here looks for the same title and author; only the form in the app does.
  // What the second answer should be is not decided (#4444), so only the stored songs are counted.
  it.failing('the same song sent twice is stored once', async () => {
    const body = input('sent twice');
    expect((await post(key.teacher, body)).status).toBe(201);
    await post(key.teacher, body);
    expect(await songsBy('title', body.title)).toHaveLength(1);
  });

  it('a song without a title is refused', async () => {
    const author = `${AUTHOR} untitled`;
    const { status, json } = await post(key.teacher, { ...input('x'), title: undefined, author });
    expect(status).toBe(422);
    expect(json.error).toContain('Validation failed');
    expect(await songsBy('author', author)).toEqual([]);
  });

  it('the same key lists, changes and deletes the song', async () => {
    const { status, json: added } = await post(key.teacher, input('edit me'));
    expect(status).toBe(201);
    const call = { bearer: key.teacher };
    const byId = `/api/song?id=${added.id}`;

    const body = input('edited', { tempo: 90 });
    const put = await readResponse(await PUT(apiRequest(byId, { ...call, method: 'PUT', body })));
    expect(put.status).toBe(200);
    expect(await songsBy('title', body.title)).toMatchObject([{ id: added.id, tempo: 90 }]);

    const search = `/api/song?search=${encodeURIComponent(body.title)}`;
    const list = async () => readResponse<Answer>(await GET(apiRequest(search, call)));
    expect((await list()).json.songs?.map((song) => song.id)).toEqual([added.id]);

    const gone = await DELETE(apiRequest(byId, { ...call, method: 'DELETE' }));
    expect((await readResponse<Answer>(gone)).json.success).toBe(true);
    expect((await list()).json.songs).toEqual([]);
  });
});
