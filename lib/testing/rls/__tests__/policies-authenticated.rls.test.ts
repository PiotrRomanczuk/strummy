/**
 * Policies apply `to authenticated` (or `to service_role`), never to every
 * role (migration `20261208090400_policies_to_authenticated.sql`, DB-18).
 *
 *   - anon reads nothing from the tables whose policies moved, even where
 *     rows exist (skills holds the shared catalogue; the fixture adds lessons),
 *   - anon cannot write through a policy that used to apply to it,
 *   - a signed-in teacher still reads the catalogue and its own lesson.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const MOVED_TABLES = [
  'agent_execution_logs',
  'ai_generations',
  'ai_usage_stats',
  'api_keys',
  'apple_shortcut_song_import_log',
  'assignments',
  'audit_log',
  'auth_events',
  'auth_rate_limits',
  'fretboard_presets',
  'in_app_notifications',
  'lessons',
  'notification_log',
  'notification_queue',
  'practice_sessions',
  'profiles',
  'skills',
  'spotify_matches',
  'student_repertoire',
  'sync_conflicts',
  'system_logs',
  'theoretical_course_access',
  'theoretical_courses',
  'theoretical_lessons',
  'user_integrations',
  'webhook_subscriptions',
] as const;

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

  // Smoke check, not proof of the role change: most of these policies were
  // already false for anon before the migration (auth.uid() is null). It
  // guards against the move opening anything to signed-out callers.
  it.each(MOVED_TABLES)('anon reads nothing from %s', async (table) => {
    const { data, error } = await anon.from(table).select('*').limit(1);
    // Either no policy applies (empty result) or the table grant refuses.
    if (error) expect(error.code).toBe('42501');
    else expect(data).toEqual([]);
  });

  it('anon cannot add a skill', async () => {
    const name = `rls-anon-skill-${Date.now()}`;
    const { error } = await anon.from('skills').insert({ name });
    expect(error).not.toBeNull();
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
