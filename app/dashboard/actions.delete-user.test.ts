/**
 * deleteUser() Security Tests
 *
 * CRITICAL: deleteUser() deactivates (soft-deletes) another user's Profile and
 * bans their auth account. Two invariants matter:
 *   1. Only admins may call it (caller's own admin flag, resolved by `user_id`
 *      — not `id` — since profiles.id and auth.users.id diverged after the
 *      2026-07-27 identity-model rebuild).
 *   2. An admin can never deactivate their OWN account. That guard must
 *      compare the caller's own `profiles.id` against the target `userId`
 *      (a profiles.id), never the raw auth id against a profiles.id — those
 *      only coincided for pre-rebuild accounts.
 *
 * @see app/dashboard/actions.ts
 */

import { deleteUser } from './actions';
import { PG_LAST_ACTIVE_ADMIN } from '@/lib/api/pg-error-codes';
import { LAST_ACTIVE_ADMIN } from '@/lib/auth/last-active-admin';

// The caller comes from the action gate (lib/auth/action-auth.ts), which reads
// the session and profile (by `user_id`) through getUserWithRolesSSR.
const mockSession = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockSession(),
}));

const session = (overrides: Record<string, unknown> = {}) => ({
  user: { id: ADMIN_AUTH_ID },
  profileId: ADMIN_PROFILE_ID,
  isAdmin: true,
  isTeacher: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
  ...overrides,
});

// The admin client as deleteUser drives it through saveWithAccountBan
// (lib/auth/account-ban.ts): read the target's sign-in account, ban it, then
// update the profile; a failed update reads the account again before lifting
// the ban.
const mockAdminUpdate = jest.fn();
const mockAdminUpdateEq = jest.fn();
const mockUpdateResult = jest.fn();
const mockUpdateUserById = jest.fn();
const mockAdminSelectEq = jest.fn();
const mockReadAccount = jest.fn();
// is_last_active_admin, as isOnlyActiveAdmin asks it (lib/auth/last-active-admin.ts).
const mockIsLastAdmin = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({
    auth: {
      admin: {
        updateUserById: (id: string, data: unknown) => mockUpdateUserById(id, data),
      },
    },
    rpc: (fn: string, args: unknown) => mockIsLastAdmin(fn, args),
    from: () => ({
      update: (values: unknown) => {
        mockAdminUpdate(values);
        return {
          eq: (field: string, value: string) => {
            mockAdminUpdateEq(field, value);
            return { select: () => ({ single: () => mockUpdateResult() }) };
          },
        };
      },
      select: () => ({
        eq: (field: string, value: string) => {
          mockAdminSelectEq(field, value);
          return { maybeSingle: () => mockReadAccount() };
        },
      }),
    }),
  })),
}));

const ADMIN_AUTH_ID = 'auth-admin-1';
const ADMIN_PROFILE_ID = 'a0000000-1111-4111-8111-000000000001';
const TARGET_PROFILE_ID = 'a0000000-2222-4222-8222-000000000002';
const TARGET_AUTH_ID = 'auth-target-1';

describe('deleteUser - Authorization & Self-Protection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSession.mockResolvedValue(session());
    mockUpdateResult.mockResolvedValue({ data: { id: TARGET_PROFILE_ID }, error: null });
    mockUpdateUserById.mockResolvedValue({ error: null });
    mockReadAccount.mockResolvedValue({
      data: { user_id: TARGET_AUTH_ID, is_active: true },
      error: null,
    });
    mockIsLastAdmin.mockResolvedValue({ data: false, error: null });
  });

  it('rejects unauthenticated callers', async () => {
    mockSession.mockResolvedValue(session({ user: null, profileId: '', isAdmin: false }));
    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow('Unauthorized');
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('rejects a session whose account has no profile', async () => {
    mockSession.mockResolvedValue(session({ profileId: '', isAdmin: false }));
    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow('Unauthorized');
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('rejects a non-admin caller', async () => {
    mockSession.mockResolvedValue(session({ isAdmin: false, isTeacher: true }));
    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(
      'Unauthorized: Admin access required'
    );
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('blocks an admin from deactivating their own profile (by profiles.id, not auth id)', async () => {
    // The caller's auth id (ADMIN_AUTH_ID) never equals a profiles.id
    // post-rebuild — the guard must compare profile.id === userId instead.
    await expect(deleteUser(ADMIN_PROFILE_ID)).rejects.toThrow(
      'You cannot deactivate your own account'
    );
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('allows an admin to deactivate a different profile', async () => {
    const result = await deleteUser(TARGET_PROFILE_ID);
    expect(result.success).toBe(true);
    expect(mockAdminUpdate).toHaveBeenCalledWith(expect.objectContaining({ is_active: false }));
    expect(mockAdminUpdateEq).toHaveBeenCalledWith('id', TARGET_PROFILE_ID);
  });

  it('bans the target AUTH id, never the profile id', async () => {
    // auth.admin takes an auth.users id; `userId` is a profiles.id. The two id
    // spaces are independent, so the ban must go to the account read from
    // profiles.user_id.
    const result = await deleteUser(TARGET_PROFILE_ID);

    expect(result.success).toBe(true);
    expect(mockAdminSelectEq).toHaveBeenCalledWith('id', TARGET_PROFILE_ID);
    expect(mockUpdateUserById).toHaveBeenCalledWith(
      TARGET_AUTH_ID,
      expect.objectContaining({ ban_duration: expect.any(String) })
    );
    expect(mockUpdateUserById).not.toHaveBeenCalledWith(TARGET_PROFILE_ID, expect.anything());
  });

  it('bans before it deactivates: no ban, no deactivation', async () => {
    const order: string[] = [];
    mockUpdateUserById.mockImplementation(async () => {
      order.push('ban');
      return { error: null };
    });
    mockUpdateResult.mockImplementation(async () => {
      order.push('profile');
      return { data: { id: TARGET_PROFILE_ID }, error: null };
    });

    await expect(deleteUser(TARGET_PROFILE_ID)).resolves.toEqual({ success: true });
    expect(order).toEqual(['ban', 'profile']);
  });

  it('skips the ban for a shadow profile with no auth account, without reporting failure', async () => {
    mockReadAccount.mockResolvedValue({ data: { user_id: null, is_active: true }, error: null });

    await expect(deleteUser(TARGET_PROFILE_ID)).resolves.toEqual({ success: true });
    expect(mockAdminUpdate).toHaveBeenCalledWith(expect.objectContaining({ is_active: false }));
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  // OpenProject #4059: no ban means no deactivation, and the answer is an error.
  it('answers a failed ban with an error and leaves the profile untouched', async () => {
    mockUpdateUserById.mockResolvedValue({ error: { message: 'ban failed' } });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(
      /^Could not block sign-in, the person was not deactivated$/
    );
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('treats a failed read of the sign-in account as an error, not as "no account"', async () => {
    mockReadAccount.mockResolvedValue({ data: null, error: { message: 'internal text' } });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(/^Could not save the profile$/);
    expect(mockUpdateUserById).not.toHaveBeenCalled();
    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('answers an unknown profile with an error', async () => {
    mockReadAccount.mockResolvedValue({ data: null, error: null });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(/^User not found$/);
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  it('lifts the ban again when the profile update fails', async () => {
    mockUpdateResult.mockResolvedValue({ data: null, error: { code: '23514', message: 'x' } });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(/^Could not save the profile$/);
    expect(
      mockUpdateUserById.mock.calls.map(([id, { ban_duration }]) => [id, ban_duration])
    ).toEqual([
      [TARGET_AUTH_ID, '876000h'],
      [TARGET_AUTH_ID, 'none'],
    ]);
  });

  it('refuses the last active admin before writing anything (OpenProject #4086)', async () => {
    mockIsLastAdmin.mockResolvedValue({ data: true, error: null });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(LAST_ACTIVE_ADMIN);
    expect(mockIsLastAdmin).toHaveBeenCalledWith('is_last_active_admin', {
      p_profile_id: TARGET_PROFILE_ID,
    });
    expect(mockAdminUpdate).not.toHaveBeenCalled();
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  it('answers the database refusal with the fixed text, not the database message', async () => {
    mockUpdateResult.mockResolvedValue({
      data: null,
      error: { code: PG_LAST_ACTIVE_ADMIN, message: 'last_active_admin: internal text' },
    });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(LAST_ACTIVE_ADMIN);
  });

  it('does not pass any other database message on', async () => {
    mockUpdateResult.mockResolvedValue({
      data: null,
      error: { code: '23514', message: 'internal text' },
    });

    await expect(deleteUser(TARGET_PROFILE_ID)).rejects.toThrow(/^Could not save the profile$/);
  });
});
