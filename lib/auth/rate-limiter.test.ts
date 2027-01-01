/**
 * What the limiter answers for a given count, and what it does when the
 * database does not answer, which the real one cannot be asked to do. What is
 * recorded and counted, and the window, are proven on the real database:
 * sign-in-limits.rls.test.ts and rate-limiter.rls.test.ts.
 */

import {
  checkAuthRateLimit,
  cleanupExpiredAuthEntries,
  clearAllAuthRateLimits,
  resetAuthRateLimit,
} from './rate-limiter';

const mockRpc = jest.fn();
const mockInsert = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc, from: mockFrom }),
}));

const WHO = 'test@example.test:203.0.113.7';
/** The database answers with the attempts in the window, this one included. */
const counted = (count: number | null) => mockRpc.mockResolvedValue({ data: count, error: null });

beforeEach(() => {
  jest.resetAllMocks();
  mockInsert.mockResolvedValue({ error: null });
  mockFrom.mockReturnValue({ insert: mockInsert });
});

describe('checkAuthRateLimit', () => {
  it.each([
    ['passwordReset', 5, 60],
    ['login', 10, 15],
    ['signup', 3, 60],
    ['resendEmail', 3, 60],
  ] as const)(
    '%s: %i attempts pass, the next waits %i minutes',
    async (operation, max, minutes) => {
      counted(1);
      const first = await checkAuthRateLimit(WHO, operation);
      expect(first).toMatchObject({ allowed: true, remaining: max - 1 });
      expect(first.retryAfter).toBeUndefined();

      counted(max);
      expect(await checkAuthRateLimit(WHO, operation)).toMatchObject({
        allowed: true,
        remaining: 0,
      });

      counted(max + 1);
      const refused = await checkAuthRateLimit(WHO, operation);
      expect(refused).toMatchObject({ allowed: false, remaining: 0, retryAfter: minutes * 60 });
      // Too many attempts, not an outage: the two read differently on the form.
      expect(refused.isUnchecked).toBeUndefined();
    }
  );

  it('records the attempt before it counts', async () => {
    const order: string[] = [];
    mockInsert.mockImplementationOnce(async () => {
      await Promise.resolve();
      order.push('recorded');
      return { error: null };
    });
    mockRpc.mockImplementationOnce(async () => {
      order.push('counted');
      return { data: 1, error: null };
    });
    await checkAuthRateLimit(WHO, 'login');
    expect(order).toEqual(['recorded', 'counted']);
  });

  it('treats a missing count as this attempt alone', async () => {
    counted(null);
    expect(await checkAuthRateLimit(WHO, 'passwordReset')).toMatchObject({
      allowed: true,
      remaining: 4,
    });
  });

  describe('when the database does not answer', () => {
    const dropped = { data: null, error: { message: 'fetch failed' } };
    const refused = { allowed: false, remaining: 0, retryAfter: 60, isUnchecked: true };
    const attempt = () => checkAuthRateLimit(WHO, 'login');
    let logged: jest.SpyInstance;

    beforeEach(() => {
      logged = jest.spyOn(console, 'error').mockImplementation();
      counted(1);
    });
    afterEach(() => logged.mockRestore());

    it('lets one dropped request pass', async () => {
      mockInsert.mockResolvedValueOnce(dropped);
      mockRpc.mockResolvedValueOnce(dropped);
      expect(await attempt()).toMatchObject({ allowed: true, remaining: 9 });
      expect(logged).not.toHaveBeenCalled();
    });

    it('refuses as unchecked when the attempt cannot be recorded twice, without counting', async () => {
      mockInsert.mockResolvedValueOnce(dropped).mockResolvedValueOnce(dropped);
      expect(await attempt()).toMatchObject(refused);
      expect(mockRpc).not.toHaveBeenCalled();
      expect(logged).toHaveBeenCalledTimes(1);
    });

    it('refuses as unchecked when the attempts cannot be counted twice', async () => {
      mockRpc.mockResolvedValueOnce(dropped).mockResolvedValueOnce(dropped);
      expect(await attempt()).toMatchObject(refused);
      expect(logged).toHaveBeenCalledTimes(1);
    });

    it('refuses as unchecked when the request throws', async () => {
      mockRpc.mockRejectedValue(new Error('Connection failed'));
      expect(await attempt()).toMatchObject(refused);
    });
  });
});

describe('housekeeping', () => {
  // Not run on the real database: it would delete other runs' rows there.
  it('asks the database to drop expired attempts', async () => {
    mockRpc.mockResolvedValue({ error: null });
    await cleanupExpiredAuthEntries();
    expect(mockRpc).toHaveBeenCalledWith('cleanup_auth_rate_limits');
  });

  it.each([
    ['resetAuthRateLimit', () => resetAuthRateLimit(WHO, 'passwordReset')],
    ['clearAllAuthRateLimits', () => clearAllAuthRateLimits()],
    ['cleanupExpiredAuthEntries', () => cleanupExpiredAuthEntries()],
  ])('%s does not stop its caller when the database fails', async (_name, run) => {
    mockFrom.mockImplementation(() => {
      throw new Error('DB error');
    });
    mockRpc.mockRejectedValue(new Error('DB error'));
    await expect(run()).resolves.toBeUndefined();
  });
});
