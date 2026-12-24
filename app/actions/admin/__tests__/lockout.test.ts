import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { updateProfileOnOwnSession } from '@/lib/services/profile-own-session';
import { getLockedAccounts, unlockAccount } from '../lockout';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
// By default the admin's own session finds nobody (a demo account), so the admin client is next.
jest.mock('@/lib/services/profile-own-session', () => ({
  updateProfileOnOwnSession: jest.fn().mockResolvedValue(false),
}));

const adminOrder = jest.fn();
const adminUpdateEq = jest.fn();
const adminUpdate = jest.fn(() => ({ eq: adminUpdateEq }));
const adminFrom = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({ from: adminFrom })),
}));

const LOCKED_ID = '5f1d7c1e-3b0a-4d6c-9a43-2f8b8e0c1a11';
const LOCKED_ROW = {
  id: LOCKED_ID,
  email: 'locked@example.com',
  full_name: 'Locked User',
  failed_login_attempts: 5,
  locked_until: '2999-01-01T00:00:00Z',
};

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
  adminOrder.mockResolvedValue({ data: [LOCKED_ROW], error: null });
  adminUpdateEq.mockResolvedValue({ error: null });
  adminFrom.mockReturnValue({
    select: () => ({ gt: () => ({ order: adminOrder }) }),
    update: adminUpdate,
  });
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
          email: 'locked@example.com',
          fullName: 'Locked User',
          failedLoginAttempts: 5,
          lockedUntil: '2999-01-01T00:00:00Z',
        },
      ],
    });
  });

  it('answers with a fixed sentence when the read fails', async () => {
    adminOrder.mockResolvedValue({ data: null, error: { message: 'relation exploded' } });
    const res = await getLockedAccounts();
    expect(res).toEqual({ success: false, error: 'Failed to fetch locked accounts' });
  });
});

describe('unlockAccount', () => {
  it("saves on the admin's own session, without the admin client", async () => {
    jest.mocked(updateProfileOnOwnSession).mockResolvedValueOnce(true);
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({ success: true });
    expect(updateProfileOnOwnSession).toHaveBeenCalledWith(LOCKED_ID, {
      failed_login_attempts: 0,
      locked_until: null,
    });
    expect(adminUpdate).not.toHaveBeenCalled();
  });

  it('answers with a fixed sentence when neither client can save', async () => {
    adminUpdateEq.mockResolvedValueOnce({ error: { message: 'relation exploded' } });
    await expect(unlockAccount(LOCKED_ID)).resolves.toEqual({
      success: false,
      error: 'Failed to unlock account',
    });
  });

  it('clears both lockout counters for an admin', async () => {
    const res = await unlockAccount(LOCKED_ID);
    expect(res.success).toBe(true);
    expect(adminUpdate).toHaveBeenCalledWith({ failed_login_attempts: 0, locked_until: null });
    expect(adminUpdateEq).toHaveBeenCalledWith('id', LOCKED_ID);
  });

  it('refuses a teacher', async () => {
    signedInAs({ isTeacher: true });
    const res = await unlockAccount(LOCKED_ID);
    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(adminUpdate).not.toHaveBeenCalled();
  });

  it('refuses a demo admin account (write)', async () => {
    signedInAs({ isAdmin: true, isDevelopment: true });
    const res = await unlockAccount(LOCKED_ID);
    expect(res.success).toBe(false);
    expect(adminUpdate).not.toHaveBeenCalled();
  });

  it.each(['', 'p2', 'not-a-uuid'])('rejects profileId %p', async (id) => {
    const res = await unlockAccount(id);
    expect(res).toEqual({ success: false, error: 'Invalid profileId' });
    expect(adminUpdate).not.toHaveBeenCalled();
  });
});
