/**
 * @jest-environment node
 *
 * Edge cases of the invite delivery helpers. The "already signed in" check runs
 * on the CALLER's session client (the RPC is admin/teacher-gated); the auth
 * server, behind `accounts.ts`, is only asked afterwards.
 */
import {
  ALREADY_SIGNED_IN,
  dispatchInvite,
  resolveInviteDelivery,
  SIGN_IN_CHECK_FAILED,
} from './invite-delivery';

jest.mock('@/lib/logger', () => ({ createLogger: () => ({ warn: jest.fn(), error: jest.fn() }) }));

jest.mock('./accounts', () => ({
  findAccountById: jest.fn(),
  inviteAccount: jest.fn(),
  sendPasswordLink: jest.fn(),
  confirmAccountEmail: jest.fn(),
}));

const accounts = jest.mocked(jest.requireMock<typeof import('./accounts')>('./accounts'));

type SessionClient = Parameters<typeof resolveInviteDelivery>[0];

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

function setAccount(lastSignInAt?: string, emailVerified = Boolean(lastSignInAt)) {
  accounts.findAccountById.mockResolvedValue({
    account: { id: AUTH_ID, emailVerified, lastSignInAt, metadata: {}, identities: [] },
    error: null,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  setAccount();
  accounts.sendPasswordLink.mockResolvedValue({ error: null });
});

describe('resolveInviteDelivery', () => {
  it('refuses when the lookup returns two rows, before touching the auth account', async () => {
    const session = sessionClient({ data: [{ id: PROFILE_ID }, { id: PROFILE_ID }], error: null });

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).rejects.toThrow(
      ALREADY_SIGNED_IN
    );
    expect(accounts.findAccountById).not.toHaveBeenCalled();
    expect(accounts.confirmAccountEmail).not.toHaveBeenCalled();
  });

  it('asks about this one profile on the caller client', async () => {
    const session = sessionClient({ data: [], error: null });

    await resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID);

    expect(session.rpc).toHaveBeenCalledWith('profiles_signed_in', { p_profile_ids: [PROFILE_ID] });
  });

  it('refuses when the account cannot be read, instead of taking it for a new one', async () => {
    const session = sessionClient({ data: [], error: null });
    accounts.findAccountById.mockResolvedValue({ account: null, error: { message: 'timed out' } });

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).rejects.toThrow(
      'timed out'
    );
  });

  it('chooses no delivery when the lookup answers with an error, and keeps its text to itself', async () => {
    const session = sessionClient({ data: null, error: { message: 'relation exploded' } });
    setAccount('2026-12-01T10:00:00.000Z');

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).rejects.toThrow(
      new Error(SIGN_IN_CHECK_FAILED)
    );
    expect(accounts.findAccountById).not.toHaveBeenCalled();
  });

  it('does nothing to the auth account when the lookup throws', async () => {
    const session = sessionClient(new Error('fetch failed'));

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).rejects.toThrow(
      'fetch failed'
    );
    expect(accounts.findAccountById).not.toHaveBeenCalled();
    expect(accounts.confirmAccountEmail).not.toHaveBeenCalled();
  });

  it('sends a password link, without unconfirming the e-mail, to an account that opened its invite', async () => {
    const session = sessionClient({ data: [], error: null });
    setAccount('2026-12-01T10:00:00.000Z');

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).resolves.toBe(
      'password-link'
    );
    expect(accounts.findAccountById).toHaveBeenCalledWith(AUTH_ID);
    expect(accounts.confirmAccountEmail).not.toHaveBeenCalled();
  });

  // GoTrue answers "already registered" to an invite for a confirmed address.
  it.each([
    ['confirmed, never signed in (made by an admin)', true, 'password-link'],
    ['not confirmed (the invite was never opened)', false, 'invite'],
  ])('an account %s', async (_state, emailVerified, delivery) => {
    const session = sessionClient({ data: [], error: null });
    setAccount(undefined, emailVerified);

    await expect(resolveInviteDelivery(session.client, PROFILE_ID, AUTH_ID)).resolves.toBe(
      delivery
    );
    expect(accounts.confirmAccountEmail).not.toHaveBeenCalled();
  });
});

describe('dispatchInvite', () => {
  it('a password link goes through the reset mail only and carries no metadata', async () => {
    await dispatchInvite(ADDRESS, 'password-link', BASE_URL, {
      inviter_name: 'A',
      password_pending: true,
    });

    expect(accounts.sendPasswordLink.mock.calls).toEqual([
      [ADDRESS, `${BASE_URL}/accept-invitation`],
    ]);
    expect(accounts.inviteAccount).not.toHaveBeenCalled();
  });
});
