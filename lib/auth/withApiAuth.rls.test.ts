/**
 * withApiAuth's API-key scope and demo-account block, on the real database:
 * real `api_keys` rows, real profiles, the real route handlers.
 *
 * - A key works only on routes that opt in with `allowApiKey: true`; on any
 *   other gated route it gets 403, while a cookie session still gets in.
 * - A demo account (`is_development`) may read but not write, on a route that
 *   has no demo check of its own (transcripts/ingest).
 *
 * @see lib/auth/withApiAuth.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  type SeededUser,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { GET as getTeacherLessons } from '@/app/api/teacher/lessons/route';
import { GET as getLessonStats } from '@/app/api/lessons/stats/route';
import { POST as ingestTranscript } from '@/app/api/transcripts/ingest/route';

type Fixture = Omit<SeededUser, 'client'>;

describeIfRls('withApiAuth — API key scope and demo accounts, on the real database', () => {
  const tag = `gate-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let service: SupabaseClient;
  let teacher: Fixture;
  let demoTeacher: Fixture;
  let teacherKey: SeededApiKey;
  let demoKey: SeededApiKey;

  beforeAll(async () => {
    service = createServiceClient();
    teacher = await createRlsUser(service, 'teacher', `${tag}-t`, { is_development: false });
    demoTeacher = await createRlsUser(service, 'teacher', `${tag}-d`, { is_development: true });
    teacherKey = await seedApiKey(service, teacher.userId, `${tag}-t`);
    demoKey = await seedApiKey(service, demoTeacher.userId, `${tag}-d`);
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    await deleteApiKeys(service, [teacherKey?.id, demoKey?.id].filter(Boolean) as string[]);
    // The profile goes with the auth user.
    for (const user of [teacher, demoTeacher].filter(Boolean)) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      if (error) throw new Error(`cleanup ${user.email}: ${error.message}`);
    }
  });

  const teacherLessons = async (bearer?: string) =>
    readResponse(await getTeacherLessons(apiRequest('/api/teacher/lessons', { bearer })));
  const lessonStats = async (bearer?: string) =>
    readResponse(await getLessonStats(apiRequest('/api/lessons/stats', { bearer })));

  it('a key reaches a route that accepts keys (allowApiKey: true)', async () => {
    actAsAnonymous();
    const { status, json } = await teacherLessons(teacherKey.key);
    expect(status).toBe(200);
    expect(json).toHaveProperty('lessons');
  });

  it('the same key is refused on a gated route that does not accept keys', async () => {
    actAsAnonymous();
    const { status, json } = await lessonStats(teacherKey.key);
    expect(status).toBe(403);
    expect(json).toEqual({ error: 'API keys are not accepted on this endpoint' });
  });

  it('a cookie session still gets into that route', async () => {
    await actAs(teacher);
    const { status, json } = await lessonStats();
    expect(status).toBe(200);
    expect(json).toHaveProperty('total');
  });

  it('a demo account may read with its key', async () => {
    actAsAnonymous();
    expect((await teacherLessons(demoKey.key)).status).toBe(200);
  });

  it('a demo account may not write, even on a route without its own demo check', async () => {
    actAsAnonymous();
    const body = {
      source: 'paste',
      external_id: `rls-${tag}-demo`,
      started_at: new Date().toISOString(),
      student_email: `nobody-${tag}@example.test`,
      transcript: 'Konto demo próbuje zapisać transkrypcję lekcji.',
    };
    const { status, json } = await readResponse(
      await ingestTranscript(apiRequest('/api/transcripts/ingest', { bearer: demoKey.key, body }))
    );
    expect(status).toBe(403);
    expect(json).toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
    const { data } = await service
      .from('lesson_transcripts')
      .select('id')
      .eq('external_id', body.external_id);
    expect(data ?? []).toEqual([]);
  });
});
