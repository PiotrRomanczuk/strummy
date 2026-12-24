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
} from '@/lib/testing/rls';
import { LOCKOUT_DURATION_MS } from '@/lib/auth/account-lockout';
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
  const lockOf = async (id: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('failed_login_attempts, locked_until')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return { attempts: data.failed_login_attempts, lockedUntil: data.locked_until };
  };
  const setLock = async (id: string, lockedUntil: Date) => {
    const { error } = await service
      .from('profiles')
      .update({ failed_login_attempts: 5, locked_until: lockedUntil.toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
  };
  const profilesOf = async (email: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('id, user_id, is_shadow, invite_email')
      .eq('email', email);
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
      const { id, email, password } = await student('in');
      for (let attempt = 0; attempt < 4; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      expect(await lockOf(id)).toEqual({ attempts: 4, lockedUntil: null });
      expect(currentSession().size).toBe(0);

      expect(await signIn(email, password)).toEqual({ success: true });

      expect(currentSession().size).toBeGreaterThan(0);
      expect(await lockOf(id)).toEqual({ attempts: 0, lockedUntil: null });
      expect(await loggedFor(email, 'signin_succeeded')).toEqual([
        ...Array.from({ length: 4 }, () => 'signin_failed'),
        'signin_succeeded',
      ]);
    });

    it('locks the account for 30 minutes at the fifth wrong password, for the right one too', async () => {
      const { id, email, password } = await student('lock');
      for (let attempt = 0; attempt < 5; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      const { attempts, lockedUntil } = await lockOf(id);
      expect(attempts).toBe(5);
      const left = Date.parse(lockedUntil) - Date.now();
      expect(left).toBeGreaterThan(LOCKOUT_DURATION_MS - 30_000);
      expect(left).toBeLessThanOrEqual(LOCKOUT_DURATION_MS);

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
      const { id, email, password } = await student('after');
      await setLock(id, new Date(Date.now() + 60_000));
      expect(await signIn(email, password)).toMatchObject({ locked: true });

      await setLock(id, new Date(Date.now() - 1_000));
      expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      expect(await lockOf(id)).toEqual({ attempts: 1, lockedUntil: null });
      expect(await signIn(email, password)).toEqual({ success: true });
    });

    it('answers an address nobody has like a wrong password and makes nothing', async () => {
      const email = address('nobody');
      for (let attempt = 0; attempt < 6; attempt++) {
        expect(await signIn(email, WRONG)).toEqual(WRONG_ANSWER);
      }
      expect(await profilesOf(email)).toEqual([]);
    });
  });

  describe('signUp', () => {
    const register = (email: string) => signUp('Ola', 'Nowak', email, CHOSEN, CHOSEN);

    it('refuses an address nobody added', async () => {
      const email = address('stranger');
      expect(await register(email)).toEqual({ error: SIGNUP_CLOSED_ERROR });
      expect(await profilesOf(email)).toEqual([]);
    });

    it('gives an added student their own profile, once the address is confirmed', async () => {
      const email = address('added');
      const profileId = await seedExpectedInvitee(service, email);
      profileIds.push(profileId);

      expect(await register(email.toUpperCase())).toEqual({ success: true });

      expect(await profilesOf(email)).toEqual([
        { id: profileId, user_id: expect.any(String), is_shadow: false, invite_email: null },
      ]);
      expect(await signIn(email, CHOSEN)).toMatchObject({ emailNotConfirmed: true });

      // The address is taken now: a second registration gets no further.
      expect(await register(email)).toEqual({ error: SIGNUP_CLOSED_ERROR });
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
