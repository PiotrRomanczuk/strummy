/**
 * The onboarding answers (user_preferences) on the real dev database: the
 * owner saves once, a second save is refused and changes nothing, and nobody
 * reaches another person's preferences — through the action (it writes only
 * the caller's own rows) or directly under RLS.
 *
 * Roles and invite credentials: lib/testing/rls/__tests__/onboarding-roles.rls.test.ts.
 * A teacher reading only their own students' preferences:
 * lib/testing/rls/__tests__/teacher-own-students-notes-features-prefs.rls.test.ts.
 *
 * @see app/actions/onboarding.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  signInAs,
} from '@/lib/testing/rls';
import type { OnboardingSavePayload } from '@/types/onboarding';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const studentPayload = (goals: string[], skillLevel: 'beginner' | 'intermediate') =>
  ({
    role: 'student',
    student: { skillLevel, goals, dailyGoalMinutes: 15, guitars: [] },
  }) satisfies OnboardingSavePayload;

describeIfRls('saveOnboarding — own preferences only, once', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const accounts: Login[] = [];
  let saveOnboarding: (p: OnboardingSavePayload) => Promise<Record<string, unknown>>;

  /** A real role-less account; `is_development: false` so the demo-account guard does not block it. */
  const roleless = async (label: string) => {
    const user = await createRlsUser(service, 'student', `onb-own-${label}-${tag}`, {
      is_student: false,
      is_development: false,
      onboarding_completed: false,
    });
    accounts.push(user);
    return user;
  };
  const prefsOf = async (profileId: string) => {
    const { data, error } = await service
      .from('user_preferences')
      .select('goals, daily_goal_minutes')
      .eq('profile_id', profileId);
    if (error) throw new Error(error.message);
    return data;
  };
  const profileOf = async (profileId: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('is_student, is_teacher, skill_level, onboarding_completed')
      .eq('id', profileId)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    ({ saveOnboarding } = await import('./onboarding'));
  }, 30_000);

  afterAll(async () => {
    // Profiles and their user_preferences rows go with the accounts.
    const failed: string[] = [];
    for (const user of accounts) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      if (error) failed.push(`${user.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('the owner saves once; a second save is refused and changes neither profile nor preferences', async () => {
    const owner = await roleless('once');
    await actAs(owner);

    expect(await saveOnboarding(studentPayload(['songs'], 'intermediate'))).toEqual({ ok: true });
    expect(await prefsOf(owner.id)).toEqual([{ goals: ['songs'], daily_goal_minutes: 15 }]);
    const after = await profileOf(owner.id);
    expect(after).toMatchObject({ is_student: true, onboarding_completed: true });

    expect(await saveOnboarding(studentPayload(['theory'], 'beginner'))).toEqual({
      error: 'Onboarding is already complete for this account',
    });
    expect(await prefsOf(owner.id)).toEqual([{ goals: ['songs'], daily_goal_minutes: 15 }]);
    expect(await profileOf(owner.id)).toEqual(after);
  });

  it("a save writes the caller's own row and never another person's", async () => {
    const first = await roleless('first');
    const second = await roleless('second');
    await actAs(first);
    expect(await saveOnboarding(studentPayload(['songs'], 'beginner'))).toEqual({ ok: true });

    await actAs(second);
    expect(await saveOnboarding(studentPayload(['improvisation'], 'beginner'))).toEqual({
      ok: true,
    });

    expect(await prefsOf(first.id)).toEqual([{ goals: ['songs'], daily_goal_minutes: 15 }]);
    expect(await prefsOf(second.id)).toEqual([
      { goals: ['improvisation'], daily_goal_minutes: 15 },
    ]);
  });

  it("another signed-in user cannot write someone else's preferences directly", async () => {
    const owner = await roleless('target');
    const intruder = await roleless('intruder');
    await actAs(owner);
    expect(await saveOnboarding(studentPayload(['songs'], 'beginner'))).toEqual({ ok: true });
    const before = await prefsOf(owner.id);

    const client = await signInAs(intruder.email, intruder.password);
    const updated = await client
      .from('user_preferences')
      .update({ goals: ['forged'] })
      .eq('profile_id', owner.id)
      .select('profile_id');
    expect(updated.data ?? []).toHaveLength(0);

    const upsert = await client
      .from('user_preferences')
      .upsert({ profile_id: owner.id, goals: ['forged'] }, { onConflict: 'profile_id' });
    expect(upsert.error).not.toBeNull();

    // An account that has no preferences yet cannot be given some by another user.
    const blank = await roleless('blank');
    const inserted = await client
      .from('user_preferences')
      .insert({ profile_id: blank.id, goals: ['forged'] });
    expect(inserted.error).not.toBeNull();

    expect(await prefsOf(owner.id)).toEqual(before);
    expect(await prefsOf(blank.id)).toEqual([]);
    expect(await prefsOf(intruder.id)).toEqual([]);
  });
});
