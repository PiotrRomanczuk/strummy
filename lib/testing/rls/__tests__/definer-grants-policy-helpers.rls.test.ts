/**
 * Role helpers read by RLS policies are no longer executable by anon
 * (migration `20261208090500_definer_grants_policy_helpers.sql`):
 *   - anon is refused each helper,
 *   - anon's reads of tables whose policies call them still come back empty,
 *     not as permission errors — no policy applies to anon any more,
 *   - a signed-in user keeps the helpers, so its policies still evaluate.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const NO_ID = '00000000-0000-0000-0000-000000000000';

const HELPERS: ReadonlyArray<[string, Record<string, unknown>]> = [
  ['is_admin', {}],
  ['is_teacher', {}],
  ['is_admin_or_teacher', {}],
  ['current_profile_id', {}],
  ['is_demo_profile', { profile_id: NO_ID }],
  ['is_development_viewer', {}],
  ['is_demo_account', {}], // 20261224160000
  ['owns_content', { p_owner_id: NO_ID }],
  ['staff_may_read_profile', { p_profile_id: NO_ID, p_is_being_added: false }], // 20261223150000
];

/** Tables whose policies call the helpers above. */
const TABLES = ['lessons', 'profiles', 'songs', 'assignments', 'skills', 'content_posts'] as const;

describeIfRls('role helpers of RLS policies — grants (rule 18)', () => {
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

  it.each(HELPERS)('refuses anon %s', async (fn, args) => {
    const { error } = await anon.rpc(fn, args);
    expect(error?.code).toBe('42501');
  });

  it.each(TABLES)('gives anon an empty read of %s, not an error', async (table) => {
    const { data, error } = await anon.from(table).select('id').limit(1);
    if (error) expect(error.code).toBe('42501');
    else expect(data).toEqual([]);
    // A permission error here would mean a policy still applies to anon.
    expect(error?.message ?? '').not.toMatch(/function/);
  });

  it('keeps the helpers for a signed-in teacher', async () => {
    const teacher = await fx.teacherA.client.rpc('is_teacher');
    expect(teacher.error).toBeNull();
    expect(teacher.data).toBe(true);

    const profile = await fx.teacherA.client.rpc('current_profile_id');
    expect(profile.error).toBeNull();
    expect(profile.data).toBe(fx.teacherA.id);
  });

  it('still evaluates policies for a signed-in teacher', async () => {
    const { data, error } = await fx.teacherA.client
      .from('lessons')
      .select('id')
      .eq('id', fx.lessonA.id);
    expect(error).toBeNull();
    expect(data).toEqual([{ id: fx.lessonA.id }]);
  });
});
