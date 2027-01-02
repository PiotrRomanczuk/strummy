/**
 * @jest-environment node
 *
 * The refusals, the texts they give, and the log line. What is written, on the
 * real database: `existing-account-role.rls.test.ts`.
 */
import { addRoleToExistingAccount } from './existing-account-role';

const mockInfo = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    info: (...args: unknown[]) => mockInfo(...args),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));

const mockFindAccount = jest.fn();
jest.mock('@/lib/auth/accounts', () => ({
  findAccountById: (id: string) => mockFindAccount(id),
}));

const maybeSingle = jest.fn();
const updateEq = jest.fn();
const update = jest.fn((_row: unknown) => ({ eq: updateEq }));
const admin = {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }), update }),
} as never;

const invite = (role: 'teacher' | 'admin') =>
  addRoleToExistingAccount(
    admin,
    { email: ' Boss@Example.TEST', fullName: 'Typed Name', phone: '222', role },
    'actor-auth'
  );

beforeEach(() => {
  jest.clearAllMocks();
  updateEq.mockResolvedValue({ error: null });
  mockFindAccount.mockResolvedValue({ account: { email: 'boss@example.test' }, error: null });
  const profile = { id: 'p1', user_id: 'auth-1', full_name: 'Real Name', phone: '111' };
  maybeSingle.mockResolvedValue({ data: profile, error: null });
});

describe('addRoleToExistingAccount', () => {
  it('throws a fixed text when the lookup fails', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    await expect(invite('teacher')).rejects.toThrow(
      /^Failed to invite user: the address could not be checked$/
    );
    expect(update).not.toHaveBeenCalled();
  });

  it.each([['new@example.test'], [undefined]])(
    'refuses an account that now uses another address (%s) and writes nothing',
    async (email) => {
      mockFindAccount.mockResolvedValue({ account: { email }, error: null });
      await expect(invite('admin')).rejects.toThrow(
        /^Failed to invite user: this address is recorded for an account that now uses another one$/
      );
      expect(mockFindAccount).toHaveBeenCalledWith('auth-1');
      expect(update).not.toHaveBeenCalled();
    }
  );

  it('throws a fixed text when the account cannot be read, and writes nothing', async () => {
    mockFindAccount.mockResolvedValue({ account: null, error: { message: 'secret detail' } });
    await expect(invite('teacher')).rejects.toThrow(
      /^Failed to invite user: the address could not be checked$/
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('logs who gave which role to whom, without the address', async () => {
    await invite('admin');
    expect(mockInfo.mock.calls).toEqual([
      [
        'Role added to an existing account',
        { actorId: 'actor-auth', targetProfileId: 'p1', role: 'admin' },
      ],
    ]);
  });

  it('throws a fixed text when the role cannot be saved', async () => {
    updateEq.mockResolvedValue({ error: { message: 'secret detail' } });
    await expect(invite('teacher')).rejects.toThrow(
      /^Failed to invite user: the role could not be saved$/
    );
  });
});
