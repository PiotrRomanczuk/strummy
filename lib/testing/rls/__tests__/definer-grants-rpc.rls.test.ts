/**
 * Grants of SECURITY DEFINER RPCs and RLS helpers
 * (migration `20261208090300_definer_grants_rpc.sql`), reached through
 * PostgREST the way a browser would:
 *   - anon is refused every function except submit_teacher_lead (the public
 *     lead form; covered by teacher-leads.rls.test.ts),
 *   - signed-in users keep the helpers their policies and code call,
 *   - a student adds a song to its own repertoire and removes it again,
 *     a teacher may not,
 *   - check_and_record_auth_rate_limit is the service role's alone.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const NO_ID = '00000000-0000-0000-0000-000000000000';

const SIGNED_IN_RPCS: ReadonlyArray<[string, Record<string, unknown>]> = [
  ['add_song_to_my_repertoire', { p_song_id: NO_ID }],
  ['remove_song_from_my_repertoire', { p_song_id: NO_ID }],
  ['can_access_lesson', { p_lesson_id: NO_ID }],
  ['can_manage_lesson', { p_lesson_id: NO_ID }],
  ['is_child_of_parent', { _student_id: NO_ID }],
  ['is_parent', {}],
  ['is_student', {}],
  ['is_theory_course_owner', { p_course_id: NO_ID }],
  ['runs_theory_course_for', { p_course_id: NO_ID, p_profile_id: NO_ID }],
  ['runs_theory_lesson_for', { p_lesson_id: NO_ID, p_profile_id: NO_ID }],
  ['teacher_teaches_student', { _teacher_id: NO_ID, _student_id: NO_ID }],
  ['current_user_roles', {}],
];

const RATE_LIMIT_ARGS = { p_identifier: 'rls-test', p_operation: 'login', p_window_ms: 1000 };

describeIfRls('SECURITY DEFINER RPCs and helpers — grants (rule 18)', () => {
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

  it.each(SIGNED_IN_RPCS)('refuses anon %s', async (fn, args) => {
    const { error } = await anon.rpc(fn, args);
    expect(error?.code).toBe('42501');
  });

  it('answers the role helpers for a signed-in user', async () => {
    const student = await fx.studentA1.client.rpc('is_student');
    expect(student.error).toBeNull();
    expect(student.data).toBe(true);

    const link = await fx.teacherA.client.rpc('teacher_teaches_student', {
      _teacher_id: fx.teacherA.id,
      _student_id: fx.studentA1.id,
    });
    expect(link.error).toBeNull();
    expect(link.data).toBe(true);

    const manage = await fx.teacherB.client.rpc('can_manage_lesson', {
      p_lesson_id: fx.lessonA.id,
    });
    expect(manage.error).toBeNull();
    expect(manage.data).toBe(false);
  });

  describe('own repertoire', () => {
    let songId: string;

    beforeAll(async () => {
      songId = await fx.seedSong('definer-grants-rpc');
    });

    const entries = async (studentId: string): Promise<number> => {
      const { count } = await fx.service
        .from('student_repertoire')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', studentId)
        .eq('song_id', songId);
      return count ?? 0;
    };

    it('lets a student add a song and remove it again', async () => {
      const added = await fx.studentA1.client.rpc('add_song_to_my_repertoire', {
        p_song_id: songId,
      });
      expect(added.error).toBeNull();
      expect(await entries(fx.studentA1.id)).toBe(1);

      const removed = await fx.studentA1.client.rpc('remove_song_from_my_repertoire', {
        p_song_id: songId,
      });
      expect(removed.error).toBeNull();
      expect(await entries(fx.studentA1.id)).toBe(0);
    });

    it('refuses a teacher, who has no repertoire of its own', async () => {
      const { error } = await fx.teacherA.client.rpc('add_song_to_my_repertoire', {
        p_song_id: songId,
      });
      expect(error?.code).toBe('23514');
      expect(await entries(fx.teacherA.id)).toBe(0);
    });
  });

  describe('check_and_record_auth_rate_limit', () => {
    it('refuses anon and a signed-in user', async () => {
      expect(
        (await anon.rpc('check_and_record_auth_rate_limit', RATE_LIMIT_ARGS)).error?.code
      ).toBe('42501');
      const teacher = await fx.teacherA.client.rpc(
        'check_and_record_auth_rate_limit',
        RATE_LIMIT_ARGS
      );
      expect(teacher.error?.code).toBe('42501');
    });
  });
});
