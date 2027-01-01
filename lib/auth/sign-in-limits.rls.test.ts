/**
 * The two limits behind the sign-in form on the real database: the number of
 * attempts per address and place, and the lock after wrong passwords, per
 * address and place and per address in all places together. Both count in `auth_rate_limits`, and both have to count
 * every attempt, also when several arrive at the same moment.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  comeFrom,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsRunId,
  rlsUserMetadata,
} from '@/lib/testing/rls';
import { signIn } from '@/app/auth/actions';
import {
  checkAccountLockout,
  FAILED_SIGN_IN,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  MAX_FAILED_ATTEMPTS_PER_ACCOUNT,
  recordFailedAttempt,
} from './account-lockout';
import { AUTH_RATE_LIMITS, checkAuthRateLimit } from './rate-limiter';

const LIMIT = AUTH_RATE_LIMITS.login.maxAttempts;
const WINDOW = AUTH_RATE_LIMITS.login.windowMs;
const times = <T>(count: number, run: () => Promise<T>) =>
  Promise.all(Array.from({ length: count }, run));

describeIfRls('attempts per address and place', () => {
  const service = createServiceClient();
  const prefix = `limits-${rlsRunId()}`;
  let made = 0;
  const freshCaller = () => `${prefix}-${++made}@example.test:203.0.113.7`;
  const allowed = (results: { allowed: boolean }[]) => results.filter((r) => r.allowed).length;

  beforeAll(() => actAsAnonymous());
  afterAll(async () => {
    const { error } = await service
      .from('auth_rate_limits')
      .delete()
      .like('identifier', `${prefix}-%`);
    if (error) throw new Error(error.message);
  });

  it('lets exactly the allowed number through, one after another', async () => {
    const caller = freshCaller();
    for (let left = LIMIT - 1; left >= 0; left--) {
      expect(await checkAuthRateLimit(caller, 'login')).toMatchObject({
        allowed: true,
        remaining: left,
      });
    }
    expect(await checkAuthRateLimit(caller, 'login')).toMatchObject({
      allowed: false,
      retryAfter: WINDOW / 1000,
    });
  });

  it('lets no more through when they arrive at the same moment', async () => {
    const caller = freshCaller();
    const results = await times(LIMIT * 4, () => checkAuthRateLimit(caller, 'login'));
    expect(allowed(results)).toBeLessThanOrEqual(LIMIT);
    expect((await checkAuthRateLimit(caller, 'login')).allowed).toBe(false);
  });

  it('refuses nobody within the limit, also at the same moment', async () => {
    const caller = freshCaller();
    expect(allowed(await times(LIMIT, () => checkAuthRateLimit(caller, 'login')))).toBe(LIMIT);
  });

  it('forgets an attempt when the window has passed, and not before', async () => {
    const attemptsAged = async (ageMs: number) => {
      const caller = freshCaller();
      const attempted_at = new Date(Date.now() - ageMs).toISOString();
      const rows = Array.from({ length: LIMIT }, () => ({
        identifier: caller,
        operation: 'login',
        attempted_at,
      }));
      const { error } = await service.from('auth_rate_limits').insert(rows);
      if (error) throw new Error(error.message);
      return (await checkAuthRateLimit(caller, 'login')).allowed;
    };
    expect(await attemptsAged(WINDOW + 5_000)).toBe(true);
    expect(await attemptsAged(WINDOW - 30_000)).toBe(false);
  });

  it('counts each operation and each caller on their own', async () => {
    const caller = freshCaller();
    await times(LIMIT + 1, () => checkAuthRateLimit(caller, 'login'));
    expect((await checkAuthRateLimit(caller, 'passwordReset')).allowed).toBe(true);
    expect((await checkAuthRateLimit(freshCaller(), 'login')).allowed).toBe(true);
  });
});

describeIfRls('the account lock', () => {
  const service = createServiceClient();
  const accounts: { email: string; userId: string }[] = [];

  const account = async (tag: string) => {
    const made = await createRlsUser(service, 'student', `lock-${tag}`);
    accounts.push(made);
    return made;
  };
  const HOME = '203.0.113.7';
  const ELSEWHERE = '198.51.100.9';
  /** Wrong passwords counted for an address, whatever the place. */
  const failuresOf = async (email: string) => {
    const { count, error } = await service
      .from('auth_rate_limits')
      .select('id', { count: 'exact', head: true })
      .eq('operation', FAILED_SIGN_IN)
      .like('identifier', `${email}:%`);
    if (error) throw new Error(error.message);
    return count;
  };

  beforeEach(() => {
    actAsAnonymous();
    comeFrom(null);
  });
  afterAll(async () => {
    comeFrom(null);
    for (const { email, userId } of accounts) {
      await service.from('auth_rate_limits').delete().like('identifier', `${email}:%`);
      await service.from('auth_events').delete().ilike('user_email', email);
      await service.auth.admin.deleteUser(userId);
    }
  }, 60_000);

  it('counts every wrong password of the same moment, and is set at the limit', async () => {
    const student = await account('together');
    const place = `${student.email}:${HOME}`;
    await times(MAX_FAILED_ATTEMPTS - 1, () => recordFailedAttempt(place));
    expect(await checkAccountLockout(place)).toEqual({ locked: false });

    await times(MAX_FAILED_ATTEMPTS * 4, () => recordFailedAttempt(place));
    expect(await failuresOf(student.email)).toBe(MAX_FAILED_ATTEMPTS * 5 - 1);
    expect(await checkAccountLockout(place)).toMatchObject({ locked: true });
  });

  it('holds where the wrong passwords came from; the person signs in from anywhere else', async () => {
    const student = await account('places');
    comeFrom(ELSEWHERE);
    for (let attempt = 0; attempt < MAX_FAILED_ATTEMPTS; attempt++) {
      await signIn(student.email, 'not-the-password-1');
    }
    expect(await signIn(student.email, student.password)).toMatchObject({ locked: true });

    comeFrom(HOME);
    expect(await signIn(student.email, student.password)).toEqual({ success: true });

    // Their success opens nothing for the other place.
    actAsAnonymous();
    comeFrom(ELSEWHERE);
    expect(await signIn(student.email, student.password)).toMatchObject({ locked: true });
  });

  it('holds everywhere once the places together reach the limit of the address', async () => {
    const student = await account('moving');
    const other = await account('bystander');
    // Somebody guessing from a new place each time, never five from one.
    for (let guess = 1; guess < MAX_FAILED_ATTEMPTS_PER_ACCOUNT; guess++) {
      await recordFailedAttempt(`${student.email}:198.51.100.${guess}`);
    }
    comeFrom(HOME);
    expect(await signIn(student.email, student.password)).toEqual({ success: true });

    // The person's own success forgets nothing of the others' guesses.
    actAsAnonymous();
    comeFrom(ELSEWHERE);
    await signIn(student.email, 'not-the-password-1');
    for (const place of [HOME, ELSEWHERE, '203.0.113.99']) {
      comeFrom(place);
      expect(await signIn(student.email, student.password)).toMatchObject({ locked: true });
    }
    expect(await signIn(other.email, other.password)).toEqual({ success: true });
  });

  it('ends when the fifth wrong password is 30 minutes old, and not before', async () => {
    const lockAged = async (ageMs: number) => {
      const { email } = await account(`aged-${ageMs}`);
      const identifier = `${email}:${HOME}`;
      const attempted_at = new Date(Date.now() - ageMs).toISOString();
      const row = { identifier, operation: FAILED_SIGN_IN, attempted_at };
      const rows = Array.from({ length: MAX_FAILED_ATTEMPTS }, () => row);
      const { error } = await service.from('auth_rate_limits').insert(rows);
      if (error) throw new Error(error.message);
      return (await checkAccountLockout(identifier)).locked;
    };
    expect(await lockAged(LOCKOUT_DURATION_MS + 5_000)).toBe(false);
    expect(await lockAged(LOCKOUT_DURATION_MS - 30_000)).toBe(true);
  });

  it('counts a wrong password, not the right one for an address still to be confirmed', async () => {
    const student = await account('confirmed');
    const email = student.email.replace('confirmed', 'unconfirmed');
    // No `email_confirm`: this account waits for the link in the mail.
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: RLS_TEST_PASSWORD,
      user_metadata: rlsUserMetadata(),
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    accounts.push({ email, userId: data.user.id });

    for (let attempt = 0; attempt <= MAX_FAILED_ATTEMPTS; attempt++) {
      expect(await signIn(email, RLS_TEST_PASSWORD)).toMatchObject({ emailNotConfirmed: true });
    }
    expect(await failuresOf(email)).toBe(0);

    await signIn(email, 'not-the-password-1');
    expect(await failuresOf(email)).toBe(1);
  });

  it('holds for the address in any letter case, as does the number of attempts', async () => {
    const student = await account('case');
    const typed = [student.email.toUpperCase(), student.email, `R${student.email.slice(1)}`];
    for (let attempt = 0; attempt < MAX_FAILED_ATTEMPTS; attempt++) {
      await signIn(typed[attempt % typed.length], 'not-the-password-1');
    }
    for (const address of typed) {
      expect(await signIn(address, student.password)).toMatchObject({ locked: true });
    }

    const { data } = await service
      .from('auth_rate_limits')
      .select('identifier')
      .ilike('identifier', `${student.email}:%`);
    expect(new Set(data?.map((row) => row.identifier))).toEqual(
      new Set([`${student.email}:unknown`])
    );
  });
});
