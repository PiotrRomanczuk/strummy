/**
 * What the mail limiter does when the count cannot be read, and the system-wide
 * threshold, which a test cannot reach on the shared database. The limit of one
 * recipient is counted for real in rate-limiter.rls.test.ts.
 */
import { checkRateLimit, checkSystemRateLimit } from './rate-limiter';

const mockRpc = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({ rpc: mockRpc })),
}));

jest.mock('@/lib/notifications/notification-logger', () => ({
  logRateLimitExceeded: jest.fn(),
  logError: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe.each([
  ['the limit of one recipient', () => checkRateLimit('profile-1')],
  ['the system-wide limit', () => checkSystemRateLimit()],
])('%s, when the count cannot be read', (_name, check) => {
  it('allows the mail after a database error', async () => {
    // A count over the limit next to the error: the error has to win.
    mockRpc.mockResolvedValue({ data: 5000, error: { message: 'DB error' } });

    await expect(check()).resolves.toEqual({ allowed: true });
  });

  it('allows the mail when the call throws', async () => {
    mockRpc.mockRejectedValue(new Error('Connection failed'));

    await expect(check()).resolves.toEqual({ allowed: true });
  });
});

describe('the system-wide limit', () => {
  it('allows the 1000th mail of the hour', async () => {
    mockRpc.mockResolvedValue({ data: 999, error: null });

    await expect(checkSystemRateLimit()).resolves.toEqual({ allowed: true });
    expect(mockRpc).toHaveBeenCalledWith('get_system_email_count_last_hour');
  });

  it('refuses once 1000 mails went out, and says to retry in an hour', async () => {
    mockRpc.mockResolvedValue({ data: 1000, error: null });

    await expect(checkSystemRateLimit()).resolves.toEqual({ allowed: false, retryAfter: 3600 });
  });
});
