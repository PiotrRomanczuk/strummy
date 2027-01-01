/**
 * Policies apply `to authenticated` (or `to service_role`), never to every
 * role (migration `20261208090400_policies_to_authenticated.sql`, DB-18).
 *
 *   - anon cannot write through a policy that used to apply to it,
 *   - a signed-in teacher still reads the catalogue and its own lesson.
 *
 * That no table has a policy for anon at all: `lib/testing/rls/anon-catalog.rls.test.ts`.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('policies apply to signed-in roles only (DB-18)', () => {
  let fx: TwoTeacherFixture;
  let anon: SupabaseClient;

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('anon cannot add a skill', async () => {
    const name = `rls-anon-skill-${Date.now()}`;
    const { error } = await anon.from('skills').insert({ name });
    expect(error?.code).toBe('42501');
    const { count } = await fx.service
      .from('skills')
      .select('id', { count: 'exact', head: true })
      .eq('name', name);
    expect(count).toBe(0);
  });

  it('a signed-in teacher still reads the skills catalogue and its own lesson', async () => {
    const skills = await fx.teacherA.client.from('skills').select('id').limit(1);
    expect(skills.error).toBeNull();
    expect(skills.data).toHaveLength(1);

    const lesson = await fx.teacherA.client
      .from('lessons')
      .select('id')
      .eq('id', fx.lessonA.id)
      .single();
    expect(lesson.error).toBeNull();
    expect(lesson.data?.id).toBe(fx.lessonA.id);
  });
});
