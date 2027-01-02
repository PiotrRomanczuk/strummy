/**
 * Lesson reads with a token instead of a cookie, on the real database: an API
 * key or a bearer session token returns its owner's lessons and nobody else's.
 * With the cookie client such a caller was anonymous to the database.
 *
 * @see lib/auth/api-read-client.ts
 */
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET as adminLessons } from '@/app/api/admin/lessons/route';
import { GET as analytics } from '@/app/api/lessons/analytics/route';
import { GET as search } from '@/app/api/lessons/search/route';
import { GET as songLessons } from '@/app/api/song/[id]/lessons/route';
import { GET as studentLessons } from '@/app/api/student/lessons/route';
import { GET } from './route';

type Lessons = { lessons: { id: string }[] };
type Analytics = {
  overview: { totalLessons: number };
  teacherPerformance: Record<string, unknown>;
};

describeIfRls('lesson reads with an API key or a bearer token', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser | undefined;
  let songId = '';
  const keys: SeededApiKey[] = [];
  const bearer: Record<'key' | 'token', { a: string; b: string }> = {
    key: { a: '', b: '' },
    token: { a: '', b: '' },
  };

  const tokenOf = async (user: SeededUser) => {
    const { data } = await user.client.auth.getSession();
    if (!data.session) throw new Error(`${user.email} has no session`);
    return data.session.access_token;
  };
  const idsOf = async (response: Response) => {
    const { status, json } = await readResponse<Lessons>(response);
    expect(status).toBe(200);
    return json.lessons.map((lesson) => lesson.id);
  };
  const listFor = async (as: string, query = '') =>
    idsOf(await GET(apiRequest(`/api/teacher/lessons${query}`, { bearer: as })));
  const songFor = async (as: string) =>
    idsOf(
      await songLessons(apiRequest(`/api/song/${songId}/lessons`, { bearer: as }), {
        params: Promise.resolve({ id: songId }),
      })
    );

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const label = `token-reads-${Date.now().toString(36)}`;
    admin = await createSignedInRlsUser(fx.service, 'admin', label);
    const [keyA, keyB] = [
      await seedApiKey(fx.service, fx.teacherA.userId, `${label}-a`),
      await seedApiKey(fx.service, fx.teacherB.userId, `${label}-b`),
    ];
    keys.push(keyA, keyB);
    bearer.key = { a: keyA.key, b: keyB.key };
    bearer.token = { a: await tokenOf(fx.teacherA), b: await tokenOf(fx.teacherB) };
    songId = await seedRow(fx.service, 'songs', { title: rlsSongTitle(label) });
    for (const lesson of [fx.lessonA, fx.lessonB]) {
      await seedRow(fx.service, 'lesson_songs', { lesson_id: lesson.id, song_id: songId });
    }
  }, 60_000);

  beforeEach(actAsAnonymous);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(
      fx.service,
      keys.map((key) => key.id)
    );
    if (songId) {
      await fx.service.from('lesson_songs').delete().eq('song_id', songId);
      await fx.service.from('songs').delete().eq('id', songId);
    }
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  describe.each(['key', 'token'] as const)('with a %s', (kind) => {
    it('a teacher lists their own lessons only', async () => {
      expect(await listFor(bearer[kind].a)).toEqual([fx.lessonA.id]);
      expect(await listFor(bearer[kind].b)).toEqual([fx.lessonB.id]);
    });

    it("asking for the other teacher's student gives nothing", async () => {
      expect(await listFor(bearer[kind].b, `?studentId=${fx.studentA1.id}`)).toEqual([]);
      expect(await listFor(bearer[kind].b, `?userId=${fx.studentA1.id}`)).toEqual([]);
    });

    it('a song shows only the own lessons it was played in, without deleted ones', async () => {
      expect(await songFor(bearer[kind].a)).toEqual([fx.lessonA.id]);
      expect(await songFor(bearer[kind].b)).toEqual([fx.lessonB.id]);

      const mark = (deleted_at: string | null) =>
        fx.service.from('lessons').update({ deleted_at }).eq('id', fx.lessonA.id);
      await mark(new Date().toISOString());
      try {
        expect(await songFor(bearer[kind].a)).toEqual([]);
      } finally {
        await mark(null);
      }
    });
  });

  it('refuses a userId that carries filter syntax (400)', async () => {
    const userId = encodeURIComponent(`${fx.studentA1.id},teacher_id.neq.${fx.teacherB.id}`);
    const response = await GET(
      apiRequest(`/api/teacher/lessons?userId=${userId}`, { bearer: bearer.key.b })
    );
    expect(response.status).toBe(400);
  });

  it('search and analytics answer a bearer token with the own lessons', async () => {
    const found = await search(apiRequest('/api/lessons/search', { bearer: bearer.token.a }));
    expect(await idsOf(found)).toEqual([fx.lessonA.id]);

    const { status, json } = await readResponse<Analytics>(
      await analytics(apiRequest('/api/lessons/analytics', { bearer: bearer.token.a }))
    );
    expect(status).toBe(200);
    expect(json.overview.totalLessons).toBe(1);
    expect(Object.keys(json.teacherPerformance)).toEqual([fx.teacherA.id]);
  });

  it('the student and admin lists answer a bearer token too', async () => {
    const own = await studentLessons(
      apiRequest('/api/student/lessons', { bearer: await tokenOf(fx.studentA1) })
    );
    expect(await idsOf(own)).toEqual([fx.lessonA.id]);

    if (!admin) throw new Error('no admin');
    const all = await adminLessons(
      apiRequest(`/api/admin/lessons?studentId=${fx.studentB1.id}`, {
        bearer: await tokenOf(admin),
      })
    );
    expect(await idsOf(all)).toEqual([fx.lessonB.id]);
  });
});
