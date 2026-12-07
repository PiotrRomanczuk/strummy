/**
 * Grants of the SECURITY DEFINER helpers whose search_path moved into their
 * definition (migration `20261207200000_definer_search_path_helpers.sql`).
 *
 * A definer function is not fenced by RLS — its grant is the only fence. These
 * tests reach the functions the way a browser would, through PostgREST:
 *   - the service-only functions refuse anon, a student and a teacher, and
 *     still serve the service role,
 *   - has_active_lesson_assignments refuses anon and serves a signed-in teacher.
 *
 * The nine maintenance functions of the same migration are already pinned by
 * baseline-grants.rls.test.ts.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const NO_ID = '00000000-0000-0000-0000-000000000000';

/** Called only by the service role or by other definer functions. */
const SERVICE_ONLY_RPCS: ReadonlyArray<[string, Record<string, unknown>]> = [
  [
    'audit_log_changes',
    { p_entity_type: 'song', p_entity_id: NO_ID, p_action: 'updated', p_changes: {} },
  ],
  ['check_auth_rate_limit', { p_identifier: 'rls-test', p_operation: 'login', p_window_ms: 1000 }],
  ['is_notification_enabled', { p_user_id: NO_ID, p_notification_type: 'lesson_recap' }],
];

describeIfRls('SECURITY DEFINER helpers — grants (rule 18)', () => {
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

  describe('service-only functions', () => {
    it.each(SERVICE_ONLY_RPCS)('refuses anon %s', async (fn, args) => {
      const { error } = await anon.rpc(fn, args);
      expect(error?.code).toBe('42501');
    });

    it.each(SERVICE_ONLY_RPCS)('refuses a signed-in student %s', async (fn, args) => {
      const { error } = await fx.studentA1.client.rpc(fn, args);
      expect(error?.code).toBe('42501');
    });

    it.each(SERVICE_ONLY_RPCS)('refuses a signed-in teacher %s', async (fn, args) => {
      const { error } = await fx.teacherA.client.rpc(fn, args);
      expect(error?.code).toBe('42501');
    });

    it('still serves the service role (read-only calls)', async () => {
      const enabled = await fx.service.rpc('is_notification_enabled', {
        p_user_id: fx.studentA1.id,
        p_notification_type: 'lesson_recap',
      });
      expect(enabled.error).toBeNull();
      expect(typeof enabled.data).toBe('boolean');

      const count = await fx.service.rpc('check_auth_rate_limit', {
        p_identifier: `rls-${fx.teacherA.id}`,
        p_operation: 'login',
        p_window_ms: 1000,
      });
      expect(count.error).toBeNull();
      expect(count.data).toBe(0);
    });
  });

  describe('has_active_lesson_assignments', () => {
    it('refuses anon', async () => {
      const { error } = await anon.rpc('has_active_lesson_assignments', { p_song_id: NO_ID });
      expect(error?.code).toBe('42501');
    });

    it('answers a signed-in teacher', async () => {
      const songId = await fx.seedSong('definer-grants');
      const { data, error } = await fx.teacherA.client.rpc('has_active_lesson_assignments', {
        p_song_id: songId,
      });
      expect(error).toBeNull();
      expect(data).toBe(false);
    });
  });
});
