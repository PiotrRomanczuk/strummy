/**
 * Student onboarding on the real dev database (#1263).
 *
 * `saveOnboarding` runs as a signed-in user (`actAs`): GoTrue checks the
 * session, the service-role writes land in the real tables. The point is the
 * security promise of the PR — onboarding never hands out the teacher or admin
 * role, however the payload is shaped — plus the invite credential rule
 * (`profiles_signed_in`) that decides "Resend invite" vs "already signed in".
 */

import '@/tests/helpers/no-log-persist';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedExpectedInvitee,
  signInAs,
} from '../index';
import { readRlsEnv } from '../env';
import type { OnboardingSavePayload, TeacherStudioData } from '@/types/onboarding';

const teacherAnswers: TeacherStudioData = {
  displayName: 'RLS Onboarding Teacher',
  instrument: 'guitar',
  yearsExperience: '7',
  studioName: 'RLS Studio',
  tagline: '',
  city: 'Warszawa',
  timezone: 'Europe/Warsaw',
  teaches: ['rock'],
  defaultLessonMinutes: 45,
  guitars: ['acoustic'],
};
const studentPayload = (skillLevel: 'beginner' | 'intermediate' | 'advanced') =>
  ({
    role: 'student',
    student: { skillLevel, goals: ['songs'], dailyGoalMinutes: 15, guitars: [] },
  }) satisfies OnboardingSavePayload;

describeIfRls('onboarding — roles and invite credentials on the real database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const userIds: string[] = [];
  let saveOnboarding: (p: OnboardingSavePayload) => Promise<Record<string, unknown>>;

  /** A real account; `is_development: false` so the demo-account guard does not block it. */
  async function account(label: string, flags: Record<string, unknown>) {
    const user = await createRlsUser(service, 'student', `onb-${label}-${token}`, {
      is_student: false,
      is_teacher: false,
      is_admin: false,
      is_development: false,
      onboarding_completed: false,
      ...flags,
    });
    userIds.push(user.userId);
    return user;
  }

  async function profileOf(id: string) {
    const { data, error } = await service
      .from('profiles')
      .select('is_student, is_teacher, is_admin, onboarding_completed, skill_level')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    ({ saveOnboarding } = await import('@/app/actions/onboarding'));
  }, 30_000);

  afterAll(async () => {
    const needle = `%${token}%`;
    await service.from('teacher_leads').delete().like('email', needle);
    await service.from('auth_rate_limits').delete().like('identifier', needle);
    for (const id of userIds) await service.auth.admin.deleteUser(id);
  }, 60_000);

  it('"I teach" on a role-less account files a request and grants no role', async () => {
    const user = await account('teach', {});
    await actAs(user);
    const result = await saveOnboarding({ role: 'teacher', teacher: teacherAnswers });

    expect(result).toMatchObject({ ok: true, pendingApproval: true });
    expect(await profileOf(user.id)).toMatchObject({
      is_teacher: false,
      is_admin: false,
      is_student: false,
      onboarding_completed: true,
    });
    const { data: lead } = await service
      .from('teacher_leads')
      .select('source')
      .eq('email', user.email)
      .single();
    expect(lead).toMatchObject({ source: 'onboarding' });
    const { data: settings } = await service
      .from('teacher_settings')
      .select('display_name')
      .eq('profile_id', user.id)
      .single();
    expect(settings).toMatchObject({ display_name: 'RLS Onboarding Teacher' });
  });

  it('"I take lessons" on a role-less account becomes a student with the chosen level', async () => {
    const user = await account('learn', {});
    await actAs(user);
    expect(await saveOnboarding(studentPayload('intermediate'))).toMatchObject({ ok: true });
    expect(await profileOf(user.id)).toMatchObject({
      is_student: true,
      is_teacher: false,
      skill_level: 'intermediate',
      onboarding_completed: true,
    });
    const { data: prefs } = await service
      .from('user_preferences')
      .select('goals')
      .eq('profile_id', user.id)
      .single();
    expect(prefs).toMatchObject({ goals: ['songs'] });
  });

  it.each([
    ['an invited student', { is_student: true }],
    ['a teacher', { is_teacher: true }],
    ['an admin', { is_admin: true }],
  ])('%s cannot use onboarding to change their role', async (label, flags) => {
    const user = await account(`deny-${label.replace(/\W/g, '')}`, flags);
    const before = await profileOf(user.id);
    await actAs(user);
    const wantsToTeach = await saveOnboarding({ role: 'teacher', teacher: teacherAnswers });
    const wantsStudent =
      'is_student' in flags ? { ok: true } : await saveOnboarding(studentPayload('advanced'));

    // An invited student may still finish the journey step as a student (below);
    // asking for the teacher role is always refused, for every holder.
    expect(wantsToTeach).toMatchObject({ error: expect.any(String) });
    if (!('is_student' in flags)) expect(wantsStudent).toMatchObject({ error: expect.any(String) });
    expect(await profileOf(user.id)).toMatchObject({
      is_teacher: before.is_teacher,
      is_admin: before.is_admin,
      is_student: before.is_student,
    });
    const { data: lead } = await service.from('teacher_leads').select('id').eq('email', user.email);
    expect(lead).toHaveLength(0);
  });

  it('an invited student keeps the level the teacher set unless they pick another, and finishes once', async () => {
    const user = await account('invited', { is_student: true, skill_level: 'intermediate' });
    await actAs(user);
    expect(await saveOnboarding(studentPayload('intermediate'))).toMatchObject({ ok: true });
    expect(await profileOf(user.id)).toMatchObject({
      is_student: true,
      is_teacher: false,
      skill_level: 'intermediate',
      onboarding_completed: true,
    });
    // Completed: a second save, even as student, is refused.
    expect(await saveOnboarding(studentPayload('beginner'))).toMatchObject({
      error: expect.any(String),
    });
    expect((await profileOf(user.id)).skill_level).toBe('intermediate');

    const other = await account('invited2', { is_student: true, skill_level: 'intermediate' });
    await actAs(other);
    await saveOnboarding(studentPayload('beginner'));
    expect((await profileOf(other.id)).skill_level).toBe('beginner');
  });

  describe('profiles_signed_in: only an account that can sign in again counts as claimed', () => {
    it('ignores an invite nobody opened, counts a password account, and answers only teachers and admins', async () => {
      const teacher = await account('rpc-t', { is_teacher: true });
      const withPassword = await account('rpc-pw', { is_student: true });

      // A pending invite: made by GoTrue, never opened, so never signed in.
      const invitedEmail = `rls-onb-rpc-inv-${token}@guitarcrm.local`;
      await seedExpectedInvitee(service, invitedEmail);
      const link = await service.auth.admin.generateLink({ type: 'invite', email: invitedEmail });
      if (link.error || !link.data.user) throw new Error(`invite failed: ${link.error?.message}`);
      userIds.push(link.data.user.id);
      const { data: invitedProfile, error } = await service
        .from('profiles')
        .update({ is_student: true, is_development: false })
        .eq('user_id', link.data.user.id)
        .select('id')
        .single();
      if (error || !invitedProfile) throw new Error(`profile failed: ${error?.message}`);

      await signInAs(withPassword.email, withPassword.password); // sets last_sign_in_at
      const ids = [invitedProfile.id, withPassword.id];
      const claimed = async (client: Awaited<ReturnType<typeof signInAs>>) => {
        const res = await client.rpc('profiles_signed_in', { p_profile_ids: ids });
        expect(res.error).toBeNull();
        return ((res.data ?? []) as { profile_id: string }[]).map((r) => r.profile_id);
      };

      const teacherClient = await signInAs(teacher.email, teacher.password);
      expect(await claimed(teacherClient)).toEqual([withPassword.id]);

      // A password alone is not enough: the account has never signed in.
      await service.auth.admin.updateUserById(link.data.user.id, {
        // Built at run time so secret scanners do not read it as a real password.
        password: ['Rls', String(Date.now()), 'Aa1!'].join('-'),
      });
      expect(await claimed(teacherClient)).toEqual([withPassword.id]);

      // A student asking learns nothing, even about themselves.
      expect(await claimed(await signInAs(withPassword.email, withPassword.password))).toEqual([]);
    });

    // #3761: GoTrue stores a password hash when the invite link is verified,
    // so only the invite's password_pending flag tells an abandoned claim apart.
    it('ignores an opened invite until the student chooses a password', async () => {
      const teacher = await account('rpc-t2', { is_teacher: true });
      const email = `rls-onb-rpc-open-${token}@guitarcrm.local`;
      await seedExpectedInvitee(service, email);
      const link = await service.auth.admin.generateLink({
        type: 'invite',
        email,
        options: { data: { password_pending: true } },
      });
      if (link.error || !link.data.user) throw new Error(`invite failed: ${link.error?.message}`);
      userIds.push(link.data.user.id);
      const { data: profile } = await service
        .from('profiles')
        .update({ is_student: true, is_development: false })
        .eq('user_id', link.data.user.id)
        .select('id')
        .single();
      if (!profile) throw new Error('profile failed');

      const env = readRlsEnv()!;
      const { createClient } = await import('@supabase/supabase-js');
      const invitee = createClient(env.supabaseUrl, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const verified = await invitee.auth.verifyOtp({
        token_hash: link.data.properties.hashed_token,
        type: 'invite',
      });
      expect(verified.error).toBeNull();

      const teacherClient = await signInAs(teacher.email, teacher.password);
      const claimed = async () => {
        const res = await teacherClient.rpc('profiles_signed_in', { p_profile_ids: [profile.id] });
        expect(res.error).toBeNull();
        return (res.data ?? []).length;
      };
      expect(await claimed()).toBe(0);

      const set = await invitee.auth.updateUser({
        password: ['Rls', String(Date.now()), 'Aa1!'].join('-'),
        data: { password_pending: false },
      });
      expect(set.error).toBeNull();
      expect(await claimed()).toBe(1);
    });
  });
});
