/**
 * @jest-environment node
 *
 * What the seam sends to the auth server and how it reads the answer, with the
 * answers scripted: refusals and 500 accounts are not states the real stack can
 * be put in on demand. Real accounts: accounts.rls.test.ts.
 */
const admin = {
  getUserById: jest.fn(),
  listUsers: jest.fn(),
  createUser: jest.fn(),
  generateLink: jest.fn(),
  inviteUserByEmail: jest.fn(),
  updateUserById: jest.fn(),
};
const resetPasswordForEmail = jest.fn();

jest.mock('server-only', () => ({}));
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ auth: { admin, resetPasswordForEmail } })),
}));

import {
  confirmAccountEmail,
  createAccount,
  createSignInLink,
  findAccountById,
  findAccountIdByEmail,
  inviteAccount,
  readAccountRecord,
  sendPasswordLink,
  setAccountBan,
  updateAccountMetadata,
} from './accounts';

const ID = 'account-1';
const EMAIL = 'anna@example.test';
const REFUSAL = { message: 'refused', status: 422, code: 'email_exists' };
const found = { data: { user: { id: ID } }, error: null };
const refused = { data: { user: null }, error: REFUSAL };

beforeEach(() => jest.resetAllMocks());

// `resetAllMocks` clears the client factory too, so it is set for each test.
beforeEach(() => {
  const { createClient } = jest.requireMock('@supabase/supabase-js');
  createClient.mockReturnValue({ auth: { admin, resetPasswordForEmail } });
});

describe('reading an account', () => {
  const record = {
    id: ID,
    email: EMAIL,
    email_confirmed_at: '2026-12-01T10:00:00Z',
    last_sign_in_at: '2026-12-02T10:00:00Z',
    user_metadata: { full_name: 'Anna' },
  };

  it('gives the application shape, or the full record', async () => {
    admin.getUserById.mockResolvedValue({ data: { user: record }, error: null });
    await expect(findAccountById(ID)).resolves.toEqual({
      account: {
        id: ID,
        email: EMAIL,
        emailVerified: true,
        lastSignInAt: '2026-12-02T10:00:00Z',
        metadata: { full_name: 'Anna' },
        identities: [],
      },
      error: null,
    });
    await expect(readAccountRecord(ID)).resolves.toEqual({ record, error: null });
    expect(admin.getUserById).toHaveBeenCalledWith(ID);
  });

  it('gives no account and the reason when the auth server refuses', async () => {
    admin.getUserById.mockResolvedValue(refused);
    await expect(findAccountById(ID)).resolves.toEqual({ account: null, error: REFUSAL });
  });
});

describe('findAccountIdByEmail', () => {
  const page = (users: { id: string; email?: string }[]) => ({ data: { users }, error: null });

  it('matches the address without case, on a later page too', async () => {
    admin.listUsers
      .mockResolvedValueOnce(page([{ id: 'other', email: 'other@example.test' }, { id: 'none' }]))
      .mockResolvedValueOnce(page([{ id: ID, email: 'Anna@Example.test' }]));
    await expect(findAccountIdByEmail(EMAIL)).resolves.toBe(ID);
    expect(admin.listUsers).toHaveBeenNthCalledWith(2, { page: 2, perPage: 100 });
  });

  it('gives up after the fifth page', async () => {
    admin.listUsers.mockResolvedValue(page([{ id: 'other', email: 'other@example.test' }]));
    await expect(findAccountIdByEmail(EMAIL)).resolves.toBeNull();
    expect(admin.listUsers).toHaveBeenCalledTimes(5);
  });

  it.each([
    ['there are no more accounts', page([])],
    ['the auth server refuses', { data: { users: [] }, error: REFUSAL }],
  ])('stops when %s', async (_case, answer) => {
    admin.listUsers.mockResolvedValue(answer);
    await expect(findAccountIdByEmail(EMAIL)).resolves.toBeNull();
    expect(admin.listUsers).toHaveBeenCalledTimes(1);
  });
});

describe('making an account', () => {
  const metadata = { full_name: 'Anna' };

  it('createAccount confirms the address', async () => {
    admin.createUser.mockResolvedValue(found);
    await expect(createAccount(EMAIL, metadata)).resolves.toEqual({ accountId: ID, error: null });
    expect(admin.createUser).toHaveBeenCalledWith({
      email: EMAIL,
      email_confirm: true,
      user_metadata: metadata,
    });
  });

  it('inviteAccount passes the landing page and the metadata', async () => {
    admin.inviteUserByEmail.mockResolvedValue(found);
    const redirectTo = 'https://app.example.test/accept-invitation';
    await expect(inviteAccount(EMAIL, { redirectTo, metadata })).resolves.toEqual({
      accountId: ID,
      error: null,
    });
    expect(admin.inviteUserByEmail).toHaveBeenCalledWith(EMAIL, { redirectTo, data: metadata });
  });

  it('createSignInLink says whether the address is confirmed', async () => {
    admin.generateLink.mockResolvedValue(found);
    await expect(createSignInLink(EMAIL, metadata)).resolves.toEqual({
      accountId: ID,
      emailVerified: false,
      error: null,
    });
    expect(admin.generateLink).toHaveBeenCalledWith({
      type: 'magiclink',
      email: EMAIL,
      options: { data: metadata },
    });
  });

  it('returns the refusal and no id', async () => {
    admin.createUser.mockResolvedValue(refused);
    admin.inviteUserByEmail.mockResolvedValue(refused);
    admin.generateLink.mockResolvedValue(refused);
    const expected = { accountId: null, error: REFUSAL };
    await expect(createAccount(EMAIL, {})).resolves.toEqual(expected);
    await expect(inviteAccount(EMAIL, { redirectTo: '/' })).resolves.toEqual(expected);
    await expect(createSignInLink(EMAIL, {})).resolves.toEqual({
      ...expected,
      emailVerified: false,
    });
  });
});

describe('changing an account', () => {
  it.each([
    [true, '876000h'],
    [false, 'none'],
  ])('setAccountBan(%s) sends ban_duration %s', async (isBanned, ban_duration) => {
    admin.updateUserById.mockResolvedValue({ error: null });
    await expect(setAccountBan(ID, isBanned)).resolves.toEqual({ error: null });
    expect(admin.updateUserById).toHaveBeenCalledWith(ID, { ban_duration });
  });

  it('confirmAccountEmail confirms the address', async () => {
    admin.updateUserById.mockResolvedValue({ error: REFUSAL });
    await expect(confirmAccountEmail(ID)).resolves.toEqual({ error: REFUSAL });
    expect(admin.updateUserById).toHaveBeenCalledWith(ID, { email_confirm: true });
  });

  it('updateAccountMetadata sends only the metadata', async () => {
    admin.updateUserById.mockResolvedValue({ error: REFUSAL });
    const metadata = { inviter_name: 'Ola' };
    await expect(updateAccountMetadata(ID, metadata)).resolves.toEqual({ error: REFUSAL });
    expect(admin.updateUserById).toHaveBeenCalledWith(ID, { user_metadata: metadata });
  });

  it('sendPasswordLink mails a link to the given page', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    await expect(sendPasswordLink(EMAIL, '/accept-invitation')).resolves.toEqual({ error: null });
    expect(resetPasswordForEmail).toHaveBeenCalledWith(EMAIL, { redirectTo: '/accept-invitation' });
  });
});
