/**
 * The auth server's own account policy: who may get an account (migration
 * 20261222210000, the Before User Created hook) and which passwords it takes.
 *
 * The app checks both too, but anyone can call GoTrue directly with the public
 * key, so these tests do exactly that: no server action, no form.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  createRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedExpectedInvitee,
} from '../index';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';

describeIfRls('Before User Created hook', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (name: string) => `rls-hook-${name}-${tag}@${RLS_EMAIL_DOMAIN}`;
  const profileIds: string[] = [];
  const userIds: string[] = [];

  const expectInvitee = async (email: string) => {
    const id = await seedExpectedInvitee(service, email);
    profileIds.push(id);
    return id;
  };
  const signUp = (email: string, password = RLS_TEST_PASSWORD) =>
    anon.auth.signUp({ email, password, options: { data: rlsUserMetadata() } });
  const accountOf = async (email: string) => {
    const { data } = await service.from('profiles').select('id, user_id').eq('email', email);
    return data ?? [];
  };

  beforeAll(() => {
    const env = readRlsEnv()!;
    service = createServiceClient();
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });

  afterAll(async () => {
    // By this run's token too: when a refusal regresses, the account exists.
    const { data } = await service.from('profiles').select('user_id').like('email', `%-${tag}@%`);
    const created = (data ?? []).map((row) => row.user_id as string | null);
    for (const id of new Set([...userIds, ...created])) {
      if (id) await service.auth.admin.deleteUser(id);
    }
    if (profileIds.length) await service.from('profiles').delete().in('id', profileIds);
  });

  it('refuses a stranger who calls the auth server directly', async () => {
    const { data, error } = await signUp(address('stranger'));
    if (data.user) userIds.push(data.user.id);
    expect(error).toMatchObject({ status: 403, message: SIGNUP_CLOSED_ERROR });
    expect(await accountOf(address('stranger'))).toEqual([]);
  });

  it('refuses a one-time code sign-in that would create an account', async () => {
    const { error } = await anon.auth.signInWithOtp({ email: address('otp') });
    expect(error?.message).toBe(SIGNUP_CLOSED_ERROR);
  });

  it('refuses an invite for an address no profile holds', async () => {
    const { data, error } = await service.auth.admin.inviteUserByEmail(address('no-profile'));
    if (data.user) userIds.push(data.user.id);
    expect(error?.message).toBe(SIGNUP_CLOSED_ERROR);
  });

  it('lets an invited student register, in any letter case, and links the profile', async () => {
    const profileId = await expectInvitee(address('student'));
    const { data, error } = await signUp(address('student').toUpperCase());
    expect(error).toBeNull();
    userIds.push(data.user!.id);
    expect(await accountOf(address('student'))).toEqual([
      { id: profileId, user_id: data.user!.id },
    ]);
  });

  it('does not count a profile that already has an account', async () => {
    const taken = await createRlsUser(service, 'student', 'hook-taken');
    userIds.push(taken.userId);
    await service
      .from('profiles')
      .update({ invite_email: address('second') })
      .eq('id', taken.id);
    const { data, error } = await signUp(address('second'));
    if (data.user) userIds.push(data.user.id);
    expect(error?.message).toBe(SIGNUP_CLOSED_ERROR);
  });

  it.each([
    ['too short', 'abc123'],
    ['no digit', 'abcdefghij'],
    ['no letter', '1234567890'],
  ])('refuses a password with %s', async (name, password) => {
    const email = address(`weak-${name.replace(' ', '-')}`);
    await expectInvitee(email);
    const { data, error } = await signUp(email, password);
    if (data.user) userIds.push(data.user.id);
    expect(error?.code).toBe('weak_password');
  });

  it.each(['anon', 'student'])('cannot be called by %s to probe addresses', async (who) => {
    let client = anon;
    if (who === 'student') {
      const student = await createRlsUser(service, 'student', 'hook-probe');
      userIds.push(student.userId);
      const env = readRlsEnv()!;
      client = createClient(env.supabaseUrl, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await client.auth.signInWithPassword(student);
    }
    const { error } = await client.rpc('hook_before_user_created', { event: {} });
    expect(error?.code).toBe('42501');
  });
});
