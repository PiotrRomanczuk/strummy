import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getLockedAccounts, unlockAccount } from '../lockout';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const readFailures = jest.fn();
const readProfiles = jest.fn();
const readAddress = jest.fn();
const clearFailures = jest.fn();
const clearLike = jest.fn(() => ({ select: clearFailures }));
const writeAudit = jest.fn();
const TABLES: Record<string, unknown> = {
  auth_rate_limits: {
    select: () => ({ eq: () => ({ gt: () => ({ order: () => ({ limit: readFailures }) }) }) }),
    delete: () => ({ eq: () => ({ like: clearLike }) }),
  },
  profiles: { select: () => ({ in: readProfiles, eq: () => ({ maybeSingle: readAddress }) }) },
  audit_log: { insert: writeAudit },
};
const adminFrom = jest.fn((table: string) => TABLES[table]);

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({ from: adminFrom })),
}));

const LOCKED_ID = '5f1d7c1e-3b0a-4d6c-9a43-2f8b8e0c1a11';
const ADDRESS = 'locked_user@example.com';
const LOCKED_ROW = { id: LOCKED_ID, email: 'Locked_User@example.com', full_name: 'Locked User' };
const FAILED_AT = '2999-01-01T00:00:00.000Z';
const failuresOf = (address: string, count = 5) =>
  Array.from({ length: count }, () => ({
    identifier: `${address}:192.0.2.1`,
    attempted_at: FAILED_AT,
  }));
const EXPLODED = { data: null, error: { message: 'relation exploded' } };

type Caller = Partial<{ isAdmin: boolean; isTeacher: boolean; isDevelopment: boolean }>;
const signedInAs = (caller: Caller | null) =>
  jest
    .mocked(getUserWithRolesSSR)
    .mockResolvedValue(
      (caller
        ? { user: { id: 'auth-1' }, profileId: 'profile-1', isDevelopment: false, ...caller }
        : { user: null, profileId: null }) as never
    );

beforeEach(() => {
  jest.clearAllMocks();
  signedInAs({ isAdmin: true });
  readFailures.mockResolvedValue({ data: failuresOf(ADDRESS), error: null });
  readProfiles.mockResolvedValue({ data: [LOCKED_ROW], error: null });
  readAddress.mockResolvedValue({ data: { email: LOCKED_ROW.email }, error: null });
  clearFailures.mockResolvedValue({ data: failuresOf(ADDRESS), error: null });
  writeAudit.mockResolvedValue({ error: null });
});

describe('getLockedAccounts', () => {
  it('refuses a teacher without touching the admin client', async () => {
    signedInAs({ isTeacher: true });
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Forbidden' });
    expect(adminFrom).not.toHaveBeenCalled();
  });

  it('refuses an anonymous caller', async () => {
    signedInAs(null);
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Unauthorized' });
    expect(adminFrom).not.toHaveBeenCalled();
  });

  it('returns mapped locked accounts for an admin', async () => {
    const res = await getLockedAccounts();
    expect(res).toEqual({
      success: true,
      accounts: [
        {
          id: LOCKED_ID,
          email: LOCKED_ROW.email,
          fullName: 'Locked User',
          failedLoginAttempts: 5,
          lockedUntil: '2999-01-01T00:30:00.000Z',
        },
      ],
    });
  });

  it('shows an account with four wrong passwords to nobody', async () => {
    readFailures.mockResolvedValue({ data: failuresOf(ADDRESS, 4), error: null });
    await expect(getLockedAccounts()).resolves.toEqual({ success: true, accounts: [] });
    expect(readProfiles).not.toHaveBeenCalled();
  });

  it('leaves out a locked address that has no account', async () => {
    readFailures.mockResolvedValue({ data: failuresOf('nobody@example.com'), error: null });
    readProfiles.mockResolvedValue({ data: [], error: null });
    await expect(getLockedAccounts()).resolves.toEqual({ success: true, accounts: [] });
  });

  it.each([
    ['the counters', readFailures],
    ['the profiles', readProfiles],
  ])('answers with a fixed sentence when %s cannot be read', async (_what, read) => {
    read.mockResolvedValue(EXPLODED);
    const res = await getLockedAccounts();
    expect(res).toEqual({ success: false, error: 'Failed to fetch locked accounts' });
  });
});

describe('unlockAccount', () => {
  it('clears the address in every place, taking its underscore literally', async () => {
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({ success: true });
    expect(clearLike).toHaveBeenCalledWith('identifier', 'locked\\_user@example.com:%');
  });

  it('writes down which admin unlocked whom', async () => {
    await unlockAccount(LOCKED_ID);
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({ entity_id: LOCKED_ID, actor_id: 'profile-1', action: 'updated' })
    );
  });

  it('still unlocks when that cannot be written down', async () => {
    writeAudit.mockResolvedValue({ error: { message: 'relation exploded' } });
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({ success: true });
  });

  it('writes nothing down when there was nothing to clear', async () => {
    clearFailures.mockResolvedValue({ data: [], error: null });
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({ success: true });
    expect(writeAudit).not.toHaveBeenCalled();
  });

  it.each([
    ['the address cannot be read', readAddress],
    ['the counters cannot be cleared', clearFailures],
  ])('answers with a fixed sentence when %s', async (_what, step) => {
    step.mockResolvedValue(EXPLODED);
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({
      success: false,
      error: 'Failed to unlock account',
    });
    expect(writeAudit).not.toHaveBeenCalled();
  });

  it('refuses a teacher', async () => {
    signedInAs({ isTeacher: true });
    const res = await unlockAccount(LOCKED_ID);
    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(clearFailures).not.toHaveBeenCalled();
  });

  it('refuses a demo admin account (write)', async () => {
    signedInAs({ isAdmin: true, isDevelopment: true });
    const res = await unlockAccount(LOCKED_ID);
    expect(res.success).toBe(false);
    expect(clearFailures).not.toHaveBeenCalled();
  });

  it.each(['', 'p2', 'not-a-uuid'])('rejects profileId %p', async (id) => {
    const res = await unlockAccount(id);
    expect(res).toEqual({ success: false, error: 'Invalid profileId' });
    expect(clearFailures).not.toHaveBeenCalled();
  });
});
