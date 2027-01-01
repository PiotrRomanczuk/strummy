/**
 * Production tab endpoints on the real database: every refusal and failure
 * answers `{ error, code }` with a fixed text, so the hooks can translate the
 * code. Real route handlers, real sessions (`actAs`), the dev stack.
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
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';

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
