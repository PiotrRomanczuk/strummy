/**
 * The account actions behind /sign-in and /forgot-password on the real auth
 * server and database: what the person is told, whether a session starts in
 * their browser, and what is left on the account.
 *
 * How many attempts are allowed per address and place is not covered here.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  rlsRunId,
  rlsUserMetadata,
  seedExpectedInvitee,
  seedRow,
  updateRow,
} from '@/lib/testing/rls';
import { FAILED_SIGN_IN, LOCKOUT_DURATION_MS } from '@/lib/auth/account-lockout';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';
import { resendVerificationEmail, resetPassword, signIn, signUp } from './actions';

const WRONG = 'not-the-password-1';
const WRONG_ANSWER = { error: expect.stringContaining('Invalid email or password') };
// Built at run time so secret scanners do not read it as a real password.
const CHOSEN = ['Chosen', String(Date.now()), 'a1'].join('-');

describeIfRls('the account actions on the real auth server', () => {
  const service = createServiceClient();
  const token = `actions-${rlsRunId()}`;
  const address = (name: string) => `rls-${token}-${name}@${RLS_EMAIL_DOMAIN}`;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const userIds: string[] = [];
  const profileIds: string[] = [];

  const student = async (name: string) => {
    const made = await createRlsUser(service, 'student', `${token}-${name}`);
    userIds.push(made.userId);
    return made;
  };
  /** Wrong passwords counted for an address, newest first. */
  const failuresOf = async (email: string) => {
    const { data, error } = await service
      .from('auth_rate_limits')
      .select('attempted_at')
      .eq('operation', FAILED_SIGN_IN)
      .like('identifier', `${email}:%`)
      .order('attempted_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data.map((row) => Date.parse(row.attempted_at));
  };
  /** Moves the wrong passwords of an address back in time. */
  const age = async (email: string, ms: number) => {
    const { error } = await service
      .from('auth_rate_limits')
      .update({ attempted_at: new Date(Date.now() - ms).toISOString() })
      .eq('operation', FAILED_SIGN_IN)
      .like('identifier', `${email}:%`);
    if (error) throw new Error(error.message);
  };
  const profilesOf = async (email: string) => {
    const { data, error } = await service.from('profiles').select('id').eq('email', email);
    if (error) throw new Error(error.message);
    return data;
  };
  /** What the account log holds for this address, once the last entry has landed. */
  const loggedFor = async (email: string, last: string) => {
    for (let wait = 0; wait < 50; wait++) {
      const { data } = await service
        .from('auth_events')
        .select('event_type')
        .eq('user_email', email);
      const types = (data ?? []).map((row) => row.event_type as string).sort();
      if (types.includes(last)) return types;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`no ${last} entry for ${email}`);
  };

  beforeAll(() => {
    process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  });
  beforeEach(() => actAsAnonymous());

  afterAll(async () => {
    if (siteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
    // Also accounts a regressed refusal would have made.
    const { data } = await service.from('profiles').select('user_id').like('email', `%${token}%`);
    for (const id of new Set([...userIds, ...(data ?? []).map((row) => row.user_id as string)])) {
      if (id) await service.auth.admin.deleteUser(id);
    }
    if (profileIds.length) await service.from('profiles').delete().in('id', profileIds);
    await service.from('auth_rate_limits').delete().ilike('identifier', `%${token}%`);
    await service.from('auth_events').delete().ilike('user_email', `%${token}%`);
  }, 60_000);

  describe('signIn', () => {
    it('starts a session with the right password and forgets the failures before it', async () => {
      const { email, password } = await student('in');
      for (let attempt = 0; attempt < 4; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      expect(await failuresOf(email)).toHaveLength(4);
      expect(currentSession().size).toBe(0);

      expect(await signIn(email, password)).toEqual({ success: true });

      expect(currentSession().size).toBeGreaterThan(0);
      expect(await failuresOf(email)).toEqual([]);
      expect(await loggedFor(email, 'signin_succeeded')).toEqual([
        ...Array.from({ length: 4 }, () => 'signin_failed'),
        'signin_succeeded',
      ]);
    });

    it('locks the account for 30 minutes at the fifth wrong password, for the right one too', async () => {
      const { email, password } = await student('lock');
      for (let attempt = 0; attempt < 5; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      expect(await failuresOf(email)).toHaveLength(5);

      expect(await signIn(email, password)).toEqual({
        error: expect.stringMatching(/^Account temporarily locked .* Try again in 30 minutes\.$/),
        locked: true,
      });
      expect(currentSession().size).toBe(0);
      expect(await loggedFor(email, 'signin_locked')).toContain('signin_locked');

      // Somebody else signs in from the same place.
      const neighbour = await student('neighbour');
      expect(await signIn(neighbour.email, neighbour.password)).toEqual({ success: true });
    });

    it('starts again from zero when the lock has run out', async () => {
      const { email, password } = await student('after');
      for (let attempt = 0; attempt < 5; attempt++) await signIn(email, WRONG);
      await age(email, LOCKOUT_DURATION_MS - 60_000);
      expect(await signIn(email, password)).toMatchObject({ locked: true });

      await age(email, LOCKOUT_DURATION_MS + 1_000);
      expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      expect(await signIn(email, password)).toEqual({ success: true });
    });

    it('answers an address nobody has like a wrong password and makes nothing', async () => {
      const email = address('nobody');
      for (let attempt = 0; attempt < 5; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      // The lock says nothing about whether the address has an account.
      expect(await signIn(email, WRONG)).toMatchObject({ locked: true });
      expect(await profilesOf(email)).toEqual([]);
    });
  });

  // An account comes from an invitation only: the auth server takes no sign-ups.
  describe('signUp', () => {
    const register = (email: string) => signUp('Ola', 'Nowak', email, CHOSEN, CHOSEN);

    it('refuses an address nobody added', async () => {
      const email = address('stranger');
      expect(await register(email)).toEqual({ error: SIGNUP_CLOSED_ERROR });
      expect(await profilesOf(email)).toEqual([]);
    });

    it('refuses a student the teacher added too, and their profile goes on waiting', async () => {
      const email = address('added');
      const profileId = await seedExpectedInvitee(service, email);
      profileIds.push(profileId);

      expect(await register(email)).toEqual({ error: SIGNUP_CLOSED_ERROR });

      const { data } = await service
        .from('profiles')
        .select('user_id, is_shadow, invite_email')
        .eq('id', profileId)
        .single();
      expect(data).toEqual({ user_id: null, is_shadow: true, invite_email: email });
    });

    // The answer is the same either way; the account log shows who got as far as the auth server.
    it('asks the auth server only for an address a profile waits for, however it is typed', async () => {
      const taken = (await student('taken')).email;
      const deleted = address('deleted');
      const byInvite = address('by-invite');
      const byEmail = address('by-email');
      const deletedId = await seedExpectedInvitee(service, deleted);
      profileIds.push(deletedId);
      profileIds.push(await seedExpectedInvitee(service, byInvite));
      profileIds.push(await seedRow(service, 'profiles', { email: byEmail, is_shadow: true }));
      await updateRow(service, 'profiles', deletedId, { deleted_at: new Date().toISOString() });

      const capitalised = `R${byInvite.slice(1)}`;
      for (const email of [taken, deleted, capitalised, byEmail]) {
        expect(await register(email)).toEqual({ error: SIGNUP_CLOSED_ERROR });
      }

      for (const email of [capitalised, byEmail]) {
        expect(await loggedFor(email, 'signup_failed')).toContain('signup_failed');
      }
      const { data, error } = await service
        .from('auth_events')
        .select('event_type')
        .in('user_email', [taken, deleted]);
      expect({ data, error }).toEqual({ data: [], error: null });
    });
  });

  describe.each([
    ['resetPassword', resetPassword],
    ['resendVerificationEmail', resendVerificationEmail],
  ])('%s', (_name, ask) => {
    it('says the same for an address with and without an account', async () => {
      const waiting = address(`waiting-${ask.name.toLowerCase()}`);
      const { data, error } = await service.auth.admin.createUser({
        email: waiting,
        password: CHOSEN,
        user_metadata: rlsUserMetadata(),
      });
      if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
      userIds.push(data.user.id);
      const nobody = address(`nobody-${ask.name.toLowerCase()}`);

      expect(await ask(waiting)).toEqual({ success: true });
      expect(await ask(nobody)).toEqual({ success: true });
      expect(await profilesOf(nobody)).toEqual([]);
    });
  });
});
