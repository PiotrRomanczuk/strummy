/**
 * RLS acceptance test for `user_preferences` teacher read access (IDA-4,
 * docs/app-blueprint/01-identity-access.md).
 *
 * Existing policies only covered self + admin; migration 20260719000006
 * added a teacher SELECT policy. Proves a teacher can read a student's
 * onboarding preferences, matching the any-teacher-may-read pattern already
 * established for profiles/practice_sessions/student_repertoire.
 *
 * REQUIRES migration 20260727100000_identity_model_rls_fixes: the teacher-read
 * policy is now `is_admin_or_teacher()` TO authenticated (the 20260719000006
 * version compared `profiles.id = auth.uid()` — fail-closed for any user whose
 * profile id differs from their auth uid).
 *
 * Identity space: `user_preferences.profile_id` FKs profiles(id) — the fixture's
 * `.id` (PROFILE id) is correct everywhere below. NOTE: the LIVE baseline
 * self-read/write policies still compare `auth.uid() = profile_id`; they are
 * being repointed to `current_profile_id()` by a later migration in this
 * effort — the self-read test targets that end state.
 */

import { createClient } from '@supabase/supabase-js';
import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('user_preferences RLS — teacher read access', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // skill_level moved to profiles.skill_level (single source,
    // 20260727120000) — user_preferences no longer carries the column.
    const { error } = await fx.service.from('user_preferences').insert({
      profile_id: fx.studentA1.id,
      goals: ['play_songs', 'improve_technique'],
      learning_style: ['visual'],
    });
    if (error) throw new Error(`seed user_preferences failed: ${error.message}`);
  }, 30_000);

  afterAll(async () => {
    await fx.service.from('user_preferences').delete().eq('profile_id', fx.studentA1.id);
    await fx?.cleanup();
  });

  // skill_level lives on profiles since 20260727120000 — visibility here is
  // asserted through goals (the policy is what's under test, not the column).
  it('the owning student can read their own preferences', async () => {
    const { data, error } = await fx.studentA1.client
      .from('user_preferences')
      .select('goals')
      .eq('profile_id', fx.studentA1.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.goals).toEqual(['play_songs', 'improve_technique']);
  });

  it('a teacher can read the preferences (new policy)', async () => {
    const { data, error } = await fx.teacherA.client
      .from('user_preferences')
      .select('goals')
      .eq('profile_id', fx.studentA1.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.goals).toEqual(['play_songs', 'improve_technique']);
  });

  it("another student cannot read someone else's preferences", async () => {
    const { data, error } = await fx.studentB1.client
      .from('user_preferences')
      .select('goals')
      .eq('profile_id', fx.studentA1.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });
});

/**
 * Writes. The policies say: the owner inserts and updates their own row; nobody
 * else writes; there is no DELETE policy, so a delete (even the owner's) matches
 * no rows. A refused UPDATE/DELETE is not an error under RLS, it affects nothing,
 * so each case checks the row afterwards.
 */
describeIfRls('user_preferences RLS — writes', () => {
  let fx: TwoTeacherFixture;
  const GOALS = ['play_songs'];

  const stored = async (profileId: string) =>
    (
      await fx.service
        .from('user_preferences')
        .select('goals')
        .eq('profile_id', profileId)
        .maybeSingle()
    ).data;

  const anonymous = () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    return createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('user_preferences')
      .insert({ profile_id: fx.studentA1.id, goals: GOALS });
    if (error) throw new Error(`seed user_preferences failed: ${error.message}`);
  }, 30_000);

  afterAll(async () => {
    const ids = [fx.studentA1.id, fx.studentB1.id];
    await fx?.service.from('user_preferences').delete().in('profile_id', ids);
    await fx?.cleanup();
  });

  it('the owner updates their own preferences', async () => {
    const { data, error } = await fx.studentA1.client
      .from('user_preferences')
      .update({ goals: ['jam'] })
      .eq('profile_id', fx.studentA1.id)
      .select('goals');
    expect(error).toBeNull();
    expect(data).toEqual([{ goals: ['jam'] }]);
    expect(await stored(fx.studentA1.id)).toEqual({ goals: ['jam'] });
    await fx.service
      .from('user_preferences')
      .update({ goals: GOALS })
      .eq('profile_id', fx.studentA1.id);
  });

  it.each([
    ['another student', () => fx.studentB1.client],
    ["teacher A (the student's own teacher)", () => fx.teacherA.client],
    ['teacher B (not their teacher)', () => fx.teacherB.client],
    ['an anonymous caller', () => anonymous()],
  ])('%s cannot update the row: nothing changes', async (_who, client) => {
    const result = await client()
      .from('user_preferences')
      .update({ goals: ['changed'] })
      .eq('profile_id', fx.studentA1.id)
      .select('goals');
    expect(result.data ?? []).toEqual([]);
    expect(await stored(fx.studentA1.id)).toEqual({ goals: GOALS });
  });

  // No DELETE policy exists today: pinned as it is, owner included.
  it.each([
    ['the owner (no delete policy exists)', () => fx.studentA1.client],
    ['another student', () => fx.studentB1.client],
    ["teacher A (the student's own teacher)", () => fx.teacherA.client],
    ['teacher B (not their teacher)', () => fx.teacherB.client],
    ['an anonymous caller', () => anonymous()],
  ])('%s cannot delete the row: it stays', async (_who, client) => {
    const result = await client()
      .from('user_preferences')
      .delete()
      .eq('profile_id', fx.studentA1.id)
      .select('goals');
    expect(result.data ?? []).toEqual([]);
    expect(await stored(fx.studentA1.id)).toEqual({ goals: GOALS });
  });

  it.each([
    ['another student', () => fx.studentA1.client],
    ["teacher A (B's student is not theirs)", () => fx.teacherA.client],
    ['teacher B (even for their own student)', () => fx.teacherB.client],
    ['an anonymous caller', () => anonymous()],
  ])('%s cannot insert preferences for student B1', async (_who, client) => {
    const { error } = await client()
      .from('user_preferences')
      .insert({ profile_id: fx.studentB1.id, goals: ['x'] });
    expect(error).not.toBeNull();
    expect(await stored(fx.studentB1.id)).toBeNull();
  });

  it('the owner inserts their own row, but not on behalf of another profile', async () => {
    const other = await fx.studentB1.client
      .from('user_preferences')
      .insert({ profile_id: fx.studentA1.id, goals: ['x'] });
    expect(other.error).not.toBeNull();

    const own = await fx.studentB1.client
      .from('user_preferences')
      .insert({ profile_id: fx.studentB1.id, goals: ['own'] });
    expect(own.error).toBeNull();
    expect(await stored(fx.studentB1.id)).toEqual({ goals: ['own'] });
  });
});
