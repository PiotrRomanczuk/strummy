/**
 * @jest-environment node
 *
 * Edge cases of the invite delivery helpers. The "already signed in" check runs
 * on the CALLER's session client (the RPC is admin/teacher-gated); the admin
 * client only reads and updates the auth account afterwards.
 */
import { ALREADY_SIGNED_IN, dispatchInvite, resolveInviteDelivery } from './invite-delivery';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));

type SessionClient = Parameters<typeof resolveInviteDelivery>[0];
type AdminClient = Parameters<typeof resolveInviteDelivery>[1];

const PROFILE_ID = 'profile-target';
const AUTH_ID = 'auth-target';
const ADDRESS = 'student@example.com';
const BASE_URL = 'https://app.example.com';

function sessionClient(rpcResult: { data: unknown; error: { message: string } | null } | Error) {
  const rpc = jest.fn(() =>
    rpcResult instanceof Error ? Promise.reject(rpcResult) : Promise.resolve(rpcResult)
  );
  return { client: { rpc } as unknown as SessionClient, rpc };
}

function adminClient(lastSignInAt: string | null = null, confirmedAt = lastSignInAt) {
  const user = { id: AUTH_ID, last_sign_in_at: lastSignInAt, email_confirmed_at: confirmedAt };
  const getUserById = jest.fn(() => Promise.resolve({ data: { user }, error: null }));
  const updateUserById = jest.fn(() => Promise.resolve({ data: {}, error: null }));
  const inviteUserByEmail = jest.fn(() => Promise.resolve({ data: {}, error: null }));
  const resetPasswordForEmail = jest.fn(() => Promise.resolve({ data: {}, error: null }));
  const rpc = jest.fn();
  const client = {
    rpc,
    auth: { resetPasswordForEmail, admin: { getUserById, updateUserById, inviteUserByEmail } },
  } as unknown as AdminClient;
  return { client, rpc, getUserById, updateUserById, inviteUserByEmail, resetPasswordForEmail };
}

describe('resolveInviteDelivery', () => {
  it('refuses when the lookup returns two rows, before touching the auth account', async () => {
    const session = sessionClient({ data: [{ id: PROFILE_ID }, { id: PROFILE_ID }], error: null });
    const admin = adminClient();

    await expect(
      resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID)
    ).rejects.toThrow(ALREADY_SIGNED_IN);
    expect(admin.getUserById).not.toHaveBeenCalled();
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  it('asks about this one profile on the caller client, never on the admin client', async () => {
    const session = sessionClient({ data: [], error: null });
    const admin = adminClient();

    await resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID);

    expect(session.rpc).toHaveBeenCalledWith('profiles_signed_in', { p_profile_ids: [PROFILE_ID] });
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it('refuses when the account cannot be read, instead of taking it for a new one', async () => {
    const session = sessionClient({ data: [], error: null });
    const admin = adminClient();
    admin.getUserById.mockResolvedValue({
      data: { user: null },
      error: { message: 'timed out' },
    } as never);

    await expect(
      resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID)
    ).rejects.toThrow('timed out');
  });

  it('does nothing to the auth account when the lookup throws', async () => {
    const session = sessionClient(new Error('fetch failed'));
    const admin = adminClient();

    await expect(
      resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID)
    ).rejects.toThrow('fetch failed');
    expect(admin.getUserById).not.toHaveBeenCalled();
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  it('sends a password link, without unconfirming the e-mail, to an account that opened its invite', async () => {
    const session = sessionClient({ data: [], error: null });
    const admin = adminClient('2026-12-01T10:00:00.000Z');

    await expect(
      resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID)
    ).resolves.toBe('password-link');
    expect(admin.getUserById).toHaveBeenCalledWith(AUTH_ID);
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });

  // GoTrue answers "already registered" to an invite for a confirmed address.
  it.each([
    ['confirmed, never signed in (made by an admin)', '2026-12-01T10:00:00.000Z', 'password-link'],
    ['not confirmed (the invite was never opened)', null, 'invite'],
  ])('an account %s', async (_state, confirmedAt, delivery) => {
    const session = sessionClient({ data: [], error: null });
    const admin = adminClient(null, confirmedAt);

    await expect(
      resolveInviteDelivery(session.client, admin.client, PROFILE_ID, AUTH_ID)
    ).resolves.toBe(delivery);
    expect(admin.updateUserById).not.toHaveBeenCalled();
  });
});

describe('dispatchInvite', () => {
  it('a password link goes through the reset mail only and carries no metadata', async () => {
    const admin = adminClient();

    await dispatchInvite(admin.client, ADDRESS, 'password-link', BASE_URL, {
      inviter_name: 'A',
      password_pending: true,
    });

    expect(admin.resetPasswordForEmail).toHaveBeenCalledWith(ADDRESS, {
      redirectTo: `${BASE_URL}/accept-invitation`,
    });
    expect(admin.inviteUserByEmail).not.toHaveBeenCalled();
  });
});
