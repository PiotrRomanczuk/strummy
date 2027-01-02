/**
 * Production tab endpoints on the real database: every refusal and failure
 * answers `{ error, code }` with a fixed text, so the hooks can translate the
 * code; and a teacher's posts are listed, published and deleted as asked.
 * Real route handlers, real sessions (`actAs`), the dev stack.
 *
 * @see lib/content/production-errors.ts
 * @see app/api/content/hashtag-sets/route.ts
 * @see app/api/content/posts/route.ts
 * @see app/api/song/[id]/videos/[videoId]/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import * as hashtagSets from './hashtag-sets/route';
import * as hashtagSet from './hashtag-sets/[id]/route';
import * as posts from './posts/route';
import * as post from './posts/[id]/route';
import * as metrics from './posts/[id]/metrics/route';
import * as video from '../song/[id]/videos/[videoId]/route';

const MISSING = '00000000-0000-4000-8000-000000000000';
const idParams = (id: string) => ({ params: Promise.resolve({ id }) });
const failure = async (response: Response) =>
  readResponse<{ error: string; code: string }>(response);

type Post = { id: string; status: string; published_at: string | null };

describeIfRls('production endpoints answer with error codes', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  const token = `rls-prod-codes-${Date.now().toString(36)}`;
  const created = { sets: [] as string[], posts: [] as string[] };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong('production-codes');
  }, 60_000);

  afterAll(async () => {
    if (created.posts.length)
      await fx.service.from('content_posts').delete().in('id', created.posts);
    if (created.sets.length) await fx.service.from('hashtag_sets').delete().in('id', created.sets);
    await fx?.cleanup();
  });

  it('refuses a visitor and a student with unauthorized / forbidden', async () => {
    actAsAnonymous();
    expect(await failure(await hashtagSets.GET())).toEqual({
      status: 401,
      json: { error: 'Unauthorized', code: 'unauthorized' },
    });
    await actAs(fx.studentA1);
    expect(await failure(await posts.GET(apiRequest('/api/content/posts')))).toEqual({
      status: 403,
      json: { error: 'Forbidden', code: 'forbidden' },
    });
    const patch = apiRequest(`/api/song/${songId}/videos/${MISSING}`, {
      method: 'PATCH',
      body: { title: 'x' },
    });
    const refused = await failure(
      await video.PATCH(patch, { params: Promise.resolve({ id: songId, videoId: MISSING }) })
    );
    expect(refused).toEqual({ status: 403, json: { error: 'Forbidden', code: 'forbidden' } });
  });

  it('hashtag sets: invalid input, duplicate name and a missing set have codes', async () => {
    await actAs(fx.teacherA);
    const bad = apiRequest('/api/content/hashtag-sets', { body: { name: '' } });
    expect((await failure(await hashtagSets.POST(bad))).json.code).toBe('invalidInput');

    const body = { name: `${token}-set`, hashtags: ['#guitar'] };
    const first = await hashtagSets.POST(apiRequest('/api/content/hashtag-sets', { body }));
    const { json } = await readResponse<{ hashtagSet: { id: string } }>(first);
    created.sets.push(json.hashtagSet.id);
    expect(first.status).toBe(201);
    const again = await hashtagSets.POST(apiRequest('/api/content/hashtag-sets', { body }));
    expect(await failure(again)).toEqual({
      status: 409,
      json: { error: 'Already exists', code: 'conflict' },
    });

    const patch = apiRequest(`/api/content/hashtag-sets/${MISSING}`, {
      method: 'PATCH',
      body: { name: 'x' },
    });
    expect(await failure(await hashtagSet.PATCH(patch, idParams(MISSING)))).toEqual({
      status: 404,
      json: { error: 'Not found', code: 'notFound' },
    });
  });

  it('posts: a missing post, a bad status change and bad metrics have codes', async () => {
    await actAs(fx.teacherA);
    const bad = apiRequest('/api/content/posts', { body: { platform: 'tiktok' } });
    expect((await failure(await posts.POST(bad))).json.code).toBe('invalidInput');

    const res = await posts.POST(
      apiRequest('/api/content/posts', { body: { song_id: songId, platform: 'tiktok' } })
    );
    const { json } = await readResponse<{ post: { id: string } }>(res);
    created.posts.push(json.post.id);

    const publish = apiRequest(`/api/content/posts/${json.post.id}`, {
      method: 'PATCH',
      body: { status: 'published' },
    });
    expect(await failure(await post.PATCH(publish, idParams(json.post.id)))).toEqual({
      status: 422,
      json: { error: 'Invalid status change', code: 'invalidTransition' },
    });
    const missing = await post.GET(apiRequest(`/api/content/posts/${MISSING}`), idParams(MISSING));
    expect((await failure(missing)).json.code).toBe('notFound');

    const metric = apiRequest(`/api/content/posts/${json.post.id}/metrics`, {
      body: { views_count: -1 },
    });
    expect((await failure(await metrics.POST(metric, idParams(json.post.id)))).json.code).toBe(
      'invalidInput'
    );
  });

  describe('the posts of a teacher', () => {
    const PATH = '/api/content/posts';
    const MAY_10 = '2031-05-10T10:00:00+00:00';
    const JUNE_10 = '2031-06-10T10:00:00+00:00';
    let listed: string;
    /** Post ids by label; `other` is of another song, `foreign` of another teacher. */
    const id = {} as Record<'may' | 'june' | 'undated' | 'other' | 'foreign', string>;

    const seedPost = (values: Record<string, unknown>) =>
      seedRow(fx.service, 'content_posts', { owner_id: fx.teacherA.id, ...values });
    const stored = async (postId: string) => {
      const { data, error } = await fx.service.from('content_posts').select('*').eq('id', postId);
      if (error) throw new Error(`read post failed: ${error.message}`);
      return data as Post[];
    };
    const list = (query: Record<string, string>) =>
      posts.GET(apiRequest(`${PATH}?${new URLSearchParams(query)}`));
    const patch = async (postId: string, body: unknown) =>
      readResponse<{ post: Post }>(
        await post.PATCH(
          apiRequest(`${PATH}/${postId}`, { method: 'PATCH', body }),
          idParams(postId)
        )
      );

    // Posts go with their songs and owners.
    beforeAll(async () => {
      listed = await fx.seedSong('production-list');
      const other = await fx.seedSong('production-other');
      const may = { song_id: listed, platform: 'tiktok', scheduled_at: MAY_10 };
      id.undated = await seedPost({ song_id: listed, platform: 'tiktok' });
      id.june = await seedPost({ song_id: listed, platform: 'instagram', scheduled_at: JUNE_10 });
      id.may = await seedPost({ ...may, status: 'scheduled' });
      id.other = await seedPost({ ...may, song_id: other });
      id.foreign = await seedPost({ ...may, owner_id: fx.teacherB.id });
    });
    beforeEach(() => actAs(fx.teacherA));

    it.each<[string, Record<string, string>, (keyof typeof id)[]]>([
      ['of one song, by date, undated last', {}, ['may', 'june', 'undated']],
      ['of one platform', { platform: 'instagram' }, ['june']],
      ['with one status', { status: 'scheduled' }, ['may']],
      ['from a date on, that date included', { from: JUNE_10 }, ['june']],
      ['up to a date, that date included', { to: MAY_10 }, ['may']],
      ['between two dates', { from: '2031-05-01T00:00:00Z', to: '2031-05-31T23:59:59Z' }, ['may']],
    ])('lists the posts %s', async (_what, query, expected) => {
      const answer = await readResponse<{ posts: Post[] }>(
        await list({ song_id: listed, ...query })
      );
      expect(answer.status).toBe(200);
      expect(answer.json.posts.map((row) => row.id)).toEqual(expected.map((label) => id[label]));
    });

    it('a list the database fails to read is an error with a fixed text, not an empty list', async () => {
      const answer = await withFailingRequest({ table: 'content_posts' }, () => list({}));
      expect(await failure(answer)).toEqual({
        status: 500,
        json: { error: 'Internal server error', code: 'serverError' },
      });
    });

    it('a second post for the same song, platform and time is a conflict', async () => {
      const body = {
        song_id: listed,
        platform: 'youtube_shorts',
        scheduled_at: '2031-07-01T10:00:00Z',
      };
      const send = () => posts.POST(apiRequest(PATH, { body }));

      const first = await readResponse<{ post: Post }>(await send());
      expect(first.status).toBe(201);
      expect(first.json.post).toMatchObject({ song_id: listed, status: 'planned' });
      expect(await failure(await send())).toEqual({
        status: 409,
        json: { error: 'Already exists', code: 'conflict' },
      });
    });

    it('publishing a post without a date stores the moment it was published', async () => {
      const postId = await seedPost({ song_id: listed, platform: 'tiktok', status: 'scheduled' });
      const before = Date.now();

      const { status, json } = await patch(postId, { status: 'published' });

      expect(status).toBe(200);
      const [row] = await stored(postId);
      expect(row.status).toBe('published');
      expect(json.post.published_at).toBe(row.published_at);
      expect(Date.parse(String(row.published_at))).toBeGreaterThanOrEqual(before);
      expect(Date.parse(String(row.published_at))).toBeLessThanOrEqual(Date.now());
    });

    it('publishing a post with a date keeps that date', async () => {
      const postId = await seedPost({ song_id: listed, platform: 'tiktok', status: 'scheduled' });

      await patch(postId, { status: 'published', published_at: '2026-05-10T10:00:00Z' });

      const [row] = await stored(postId);
      expect(row).toMatchObject({ status: 'published', published_at: '2026-05-10T10:00:00+00:00' });
    });

    it('deletes the post asked for and no other', async () => {
      const postId = await seedPost({ song_id: listed, platform: 'tiktok' });

      const gone = await post.DELETE(
        apiRequest(`${PATH}/${postId}`, { method: 'DELETE' }),
        idParams(postId)
      );

      expect(await readResponse(gone)).toEqual({ status: 200, json: { success: true } });
      expect(await stored(postId)).toEqual([]);
      expect(await stored(id.undated)).toHaveLength(1);
    });
  });

  it('videos: a missing recording and a bad body have codes', async () => {
    await actAs(fx.teacherA);
    const params = { params: Promise.resolve({ id: songId, videoId: MISSING }) };
    const path = `/api/song/${songId}/videos/${MISSING}`;
    const missing = await video.PATCH(
      apiRequest(path, { method: 'PATCH', body: { title: 'x' } }),
      params
    );
    expect(await failure(missing)).toEqual({
      status: 404,
      json: { error: 'Not found', code: 'notFound' },
    });
    const bad = await video.PATCH(
      apiRequest(path, { method: 'PATCH', body: { display_order: -1 } }),
      { params: Promise.resolve({ id: songId, videoId: MISSING }) }
    );
    expect((await failure(bad)).json.code).toBe('invalidInput');
    const gone = await video.DELETE(apiRequest(path, { method: 'DELETE' }), {
      params: Promise.resolve({ id: songId, videoId: MISSING }),
    });
    expect((await failure(gone)).json.code).toBe('notFound');
  });
});
