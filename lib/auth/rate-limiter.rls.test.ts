/**
 * The auth limits on the real database: each operation counts in its own
 * window, and a reset forgets exactly one caller's attempts at one operation.
 * Counting, and the window of `login`: sign-in-limits.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createServiceClient, describeIfRls, rlsRunId } from '@/lib/testing/rls';
import { AUTH_RATE_LIMITS, checkAuthRateLimit, resetAuthRateLimit } from './rate-limiter';

type Operation = keyof typeof AUTH_RATE_LIMITS;

const MINUTE = 60_000;

describeIfRls('the auth limits', () => {
  const service = createServiceClient();
  const prefix = `limiter-${rlsRunId()}`;
  const person = (name: string) => `${prefix}-${name}@example.test:203.0.113.7`;
  /** False for too many attempts only: a database that did not answer refuses too. */
  const isAllowed = async (who: string, operation: Operation) => {
    const result = await checkAuthRateLimit(who, operation);
    expect(result.isUnchecked).toBeUndefined();
    return result.allowed;
  };

  afterAll(async () => {
    const { error } = await service
      .from('auth_rate_limits')
      .delete()
      .like('identifier', `${prefix}-%`);
    if (error) throw new Error(error.message);
  });

  it.each<[Operation, number]>([
    ['passwordReset', 60],
    ['signup', 60],
    ['resendEmail', 60],
  ])('%s: an attempt counts for %i minutes, and no longer', async (operation, minutes) => {
    const isAllowedAfter = async (ageMs: number) => {
      const identifier = person(`${operation}-${ageMs}`);
      const attempted_at = new Date(Date.now() - ageMs).toISOString();
      const row = { identifier, operation, attempted_at };
      const rows = Array.from({ length: AUTH_RATE_LIMITS[operation].maxAttempts }, () => row);
      const { error } = await service.from('auth_rate_limits').insert(rows);
      if (error) throw new Error(error.message);
      return isAllowed(identifier, operation);
    };
    expect(await isAllowedAfter(minutes * MINUTE - 30_000)).toBe(false);
    expect(await isAllowedAfter(minutes * MINUTE + 5_000)).toBe(true);
  });

  it('a reset lets that caller try that operation again, and nobody and nothing else', async () => {
    const limit = AUTH_RATE_LIMITS.signup.maxAttempts;
    const caller = person('a');
    const neighbour = person('b');
    const used = [
      [caller, 'signup'],
      [caller, 'resendEmail'],
      [neighbour, 'signup'],
    ] as const;
    for (const [who, operation] of used) {
      for (let attempt = 0; attempt < limit; attempt++) {
        expect(await isAllowed(who, operation)).toBe(true);
      }
      expect(await isAllowed(who, operation)).toBe(false);
    }

    await resetAuthRateLimit(caller, 'signup');

    expect(await checkAuthRateLimit(caller, 'signup')).toMatchObject({
      allowed: true,
      remaining: limit - 1,
    });
    expect(await isAllowed(caller, 'resendEmail')).toBe(false);
    expect(await isAllowed(neighbour, 'signup')).toBe(false);
  });
});
