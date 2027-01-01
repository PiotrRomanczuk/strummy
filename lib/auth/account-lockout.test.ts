import { DEMO_TEACHER_EMAIL } from '@/lib/demo/demo-accounts.constants';
import {
  checkAccountLockout,
  FAILED_SIGN_IN,
  lockedUntil,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  MAX_FAILED_ATTEMPTS_PER_ACCOUNT,
  recordFailedAttempt,
  resetFailedAttempts,
} from './account-lockout';

/*
 * What the answers of the database mean. That the counter holds on the real
 * database, per address and place: `sign-in-limits.rls.test.ts`.
 */
const PLACE = 'test@example.com:192.168.1.1';
const MINUTE = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const mockLimit = jest.fn();
const mockInsert = jest.fn();
const mockDeleted = jest.fn();
const mockFilter = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const query = {
        eq: (...args: unknown[]) => (mockFilter(...args), query),
        like: (...args: unknown[]) => (mockFilter(...args), query),
        gt: () => query,
        order: () => query,
        limit: mockLimit,
        then: (resolve: (answer: unknown) => void) => resolve(mockDeleted()),
      };
      return { select: () => query, delete: () => query, insert: mockInsert };
    },
  }),
}));

const mockError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockError(...args) }),
}));

const at = (identifier: string, ages: number[]) =>
  ages.map((age) => ({ identifier, attempted_at: ago(age) }));
const failures = (...ages: number[]) =>
  mockLimit.mockResolvedValue({ data: at(PLACE, ages), error: null });

beforeEach(() => {
  jest.clearAllMocks();
  mockInsert.mockResolvedValue({ error: null });
  mockDeleted.mockReturnValue({ error: null });
});

it('closes a place after 5 wrong passwords in 30 minutes, the address after 20', () => {
  expect([MAX_FAILED_ATTEMPTS, MAX_FAILED_ATTEMPTS_PER_ACCOUNT]).toEqual([5, 20]);
  expect(LOCKOUT_DURATION_MS).toBe(30 * MINUTE);
});

describe('lockedUntil', () => {
  it('is null below the limit', () => {
    expect(lockedUntil([])).toBeNull();
    expect(lockedUntil(Array(MAX_FAILED_ATTEMPTS - 1).fill(ago(0)))).toBeNull();
  });

  it('is the moment the fifth newest leaves the window, however many came before it', () => {
    const times = [1, 2, 3, 4, 5, 6].map((minutes) => ago(minutes * MINUTE));
    expect(lockedUntil(times)).toBe(Date.parse(times[4]) + LOCKOUT_DURATION_MS);
  });
});

describe('checkAccountLockout', () => {
  it('reads the wrong passwords of this address only, `_` taken literally', async () => {
    failures();
    const place = 'a_b@example.com:2001:db8::1';
    await expect(checkAccountLockout(place)).resolves.toEqual({ locked: false });
    expect(mockFilter.mock.calls).toEqual([
      ['identifier', 'a\\_b@example.com:%'],
      ['operation', FAILED_SIGN_IN],
    ]);
    expect(mockLimit).toHaveBeenCalledWith(MAX_FAILED_ATTEMPTS_PER_ACCOUNT);
  });

  it('is locked at the limit, and says for how long', async () => {
    failures(0, 0, 0, 0, 10 * MINUTE);
    const { locked, retryAfterMs } = await checkAccountLockout(PLACE);
    expect(locked).toBe(true);
    expect(retryAfterMs).toBeGreaterThan(19 * MINUTE);
    expect(retryAfterMs).toBeLessThanOrEqual(20 * MINUTE);
  });

  it('leaves other places open below the limit of the address', async () => {
    const ages = Array(MAX_FAILED_ATTEMPTS_PER_ACCOUNT - 1).fill(0);
    mockLimit.mockResolvedValue({ data: at('test@example.com:10.0.0.1', ages), error: null });
    await expect(checkAccountLockout(PLACE)).resolves.toEqual({ locked: false });
  });

  it('is locked at the limit of the address, also where no wrong password came from', async () => {
    const ages = Array.from({ length: MAX_FAILED_ATTEMPTS_PER_ACCOUNT }, (_, i) => i * MINUTE);
    const data = ages.flatMap((age, i) => at(`test@example.com:10.0.0.${i}`, [age]));
    mockLimit.mockResolvedValue({ data, error: null });
    const { locked, retryAfterMs } = await checkAccountLockout(PLACE);
    expect(locked).toBe(true);
    // The twentieth is 19 minutes old.
    expect(retryAfterMs).toBeGreaterThan(10 * MINUTE);
    expect(retryAfterMs).toBeLessThanOrEqual(11 * MINUTE);
  });

  it('reads the public demo for this place alone: visitors do not close it for each other', async () => {
    failures();
    await checkAccountLockout(`${DEMO_TEACHER_EMAIL}:10.0.0.1`);
    expect(mockFilter).toHaveBeenCalledWith('identifier', `${DEMO_TEACHER_EMAIL}:10.0.0.1`);

    const data = at(`${DEMO_TEACHER_EMAIL}:10.0.0.1`, Array(MAX_FAILED_ATTEMPTS).fill(0));
    mockLimit.mockResolvedValue({ data, error: null });
    await expect(checkAccountLockout(`${DEMO_TEACHER_EMAIL}:10.0.0.1`)).resolves.toMatchObject({
      locked: true,
    });
  });

  it('is not locked once the deciding one is too old', async () => {
    failures(0, 0, 0, 0, LOCKOUT_DURATION_MS);
    await expect(checkAccountLockout(PLACE)).resolves.toEqual({ locked: false });
  });

  it('locks nobody when the counter cannot be read, and logs it', async () => {
    mockLimit.mockResolvedValue({ data: null, error: { message: 'timed out' } });
    await expect(checkAccountLockout(PLACE)).resolves.toEqual({ locked: false });
    expect(mockError).toHaveBeenCalledTimes(1);
  });
});

describe('recordFailedAttempt and resetFailedAttempts', () => {
  it('writes one row, on the clock of the database', async () => {
    await recordFailedAttempt(PLACE);
    expect(mockInsert.mock.calls).toEqual([[{ identifier: PLACE, operation: FAILED_SIGN_IN }]]);
  });

  it('clears the wrong passwords of this address and place, not its other limits', async () => {
    await resetFailedAttempts(PLACE);
    expect(mockFilter.mock.calls).toEqual([
      ['identifier', PLACE],
      ['operation', FAILED_SIGN_IN],
    ]);
  });

  it('only logs a failed write, without the address', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'timed out' } });
    mockDeleted.mockReturnValue({ error: { message: 'timed out' } });
    await recordFailedAttempt(PLACE);
    await resetFailedAttempts(PLACE);
    expect(mockError).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(mockError.mock.calls)).not.toContain('test@example.com');
  });
});
