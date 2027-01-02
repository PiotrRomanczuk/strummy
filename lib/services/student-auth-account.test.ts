/**
 * @jest-environment node
 *
 * lib/services/student-auth-account.ts — the student sign-in account helpers
 * moved out of the dashboard server actions. The auth server is an external
 * service, faked behind `accounts.ts`; the database client is a hand-made
 * stand-in that records the calls.
 */
import { findOrCreateAuthUser, upsertStudentProfile } from './student-auth-account';

jest.mock('@/lib/auth/accounts', () => ({
  confirmAccountEmail: jest.fn(),
  createAccount: jest.fn(),
  createSignInLink: jest.fn(),
  findAccountIdByEmail: jest.fn(),
}));

const accounts = jest.mocked(
  jest.requireMock<typeof import('@/lib/auth/accounts')>('@/lib/auth/accounts')
);

type Call = [string, ...unknown[]];

function fakeAdmin(answers: {
  upsertError?: { code: string; message: string } | null;
  /** Answers to the second and later upserts (after the orphan cleanup). */
  retryError?: { message: string } | null;
  orphan?: { id: string } | null;
}) {
  let upserts = 0;
  const calls: Call[] = [];
  const done = (result: unknown) => Promise.resolve(result);
  const chain = (table: string) => ({
    upsert: (row: unknown) => {
      calls.push(['upsert', table, row]);
      upserts++;
      return done({
        error: upserts === 1 ? (answers.upsertError ?? null) : (answers.retryError ?? null),
      });
    },
    select: () => ({
      eq: () => ({ single: () => done({ data: answers.orphan ?? null }) }),
    }),
    update: (values: unknown) => ({
      eq: (column: string, value: unknown) => {
        calls.push(['update', table, values, column, value]);
        return done({ error: null });
      },
    }),
    delete: () => ({
      eq: (column: string, value: unknown) => {
        calls.push(['delete', table, column, value]);
        return done({ error: null });
      },
    }),
  });
  const client = { from: (table: string) => chain(table) };
  return { client: client as unknown as Parameters<typeof upsertStudentProfile>[0], calls };
}

const LINKED = { accountId: 'linked', emailVerified: true, error: null };
const NO_ACCOUNT = { accountId: null, error: null };
const refused = (message: string) => ({ accountId: null, error: { message } });

describe('findOrCreateAuthUser', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    accounts.findAccountIdByEmail.mockResolvedValue(null);
  });

  it('returns an existing account and makes nothing', async () => {
    accounts.findAccountIdByEmail.mockResolvedValue('existing');
    await expect(findOrCreateAuthUser('ann@example.com')).resolves.toBe('existing');
    expect(accounts.createSignInLink).not.toHaveBeenCalled();
  });

  it('confirms the address of a new account made through a sign-in link', async () => {
    accounts.createSignInLink.mockResolvedValue({ ...LINKED, emailVerified: false });
    await expect(findOrCreateAuthUser('new@example.com')).resolves.toBe('linked');
    expect(accounts.confirmAccountEmail).toHaveBeenCalledWith('linked');
  });

  it('leaves a confirmed address alone', async () => {
    accounts.createSignInLink.mockResolvedValue(LINKED);
    await expect(findOrCreateAuthUser('new@example.com')).resolves.toBe('linked');
    expect(accounts.confirmAccountEmail).not.toHaveBeenCalled();
  });

  it('falls back to createAccount when the link cannot be made', async () => {
    accounts.createSignInLink.mockResolvedValue({ ...refused('nope'), emailVerified: false });
    accounts.createAccount.mockResolvedValue({ accountId: 'created', error: null });
    await expect(findOrCreateAuthUser('new@example.com')).resolves.toBe('created');
    expect(accounts.createAccount).toHaveBeenCalledWith('new@example.com', { is_student: true });
  });

  it('throws when neither the link nor createAccount gives an account', async () => {
    accounts.createSignInLink.mockResolvedValue({ ...refused('nope'), emailVerified: false });
    accounts.createAccount.mockResolvedValue(refused('taken'));
    await expect(findOrCreateAuthUser('x@example.com')).rejects.toThrow(
      'Failed to create/find user: taken'
    );
    accounts.createSignInLink.mockResolvedValue({ ...NO_ACCOUNT, emailVerified: false });
    await expect(findOrCreateAuthUser('x@example.com')).rejects.toThrow(
      'Could not obtain user ID for shadow user'
    );
  });
});

describe('upsertStudentProfile', () => {
  it('upserts a student-only profile', async () => {
    const { client, calls } = fakeAdmin({});
    await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
    expect(calls).toEqual([
      [
        'upsert',
        'profiles',
        expect.objectContaining({ id: 'auth-1', is_student: true, is_admin: false }),
      ],
    ]);
  });

  it('throws on an error other than a duplicate address', async () => {
    const { client } = fakeAdmin({ upsertError: { code: '42501', message: 'denied' } });
    await expect(upsertStudentProfile(client, 'auth-1', 'ann@example.com')).rejects.toThrow(
      'Failed to ensure shadow profile exists'
    );
  });

  describe('duplicate address (orphan profile)', () => {
    const duplicate = { code: '23505', message: 'duplicate key profiles_email_key' };

    it('renames the orphan, moves its lessons and assignments, then deletes it', async () => {
      const { client, calls } = fakeAdmin({ upsertError: duplicate, orphan: { id: 'orphan-1' } });
      await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
      const names = calls.map(([name, table]) => `${name}:${table}`);
      expect(names).toEqual([
        'upsert:profiles',
        'update:profiles',
        'upsert:profiles',
        'update:lessons',
        'update:lessons',
        'update:assignments',
        'update:assignments',
        'delete:profiles',
      ]);
      expect(calls).toContainEqual(['delete', 'profiles', 'id', 'orphan-1']);
    });

    it('does nothing more when the address belongs to the same profile', async () => {
      const { client, calls } = fakeAdmin({ upsertError: duplicate, orphan: { id: 'auth-1' } });
      await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
      expect(calls).toHaveLength(1);
    });

    it('throws when the profile cannot be written after the cleanup', async () => {
      const { client } = fakeAdmin({
        upsertError: duplicate,
        orphan: { id: 'orphan-1' },
        retryError: { message: 'still taken' },
      });
      await expect(upsertStudentProfile(client, 'auth-1', 'ann@example.com')).rejects.toThrow(
        'Failed to create profile after cleanup: still taken'
      );
    });
  });
});
