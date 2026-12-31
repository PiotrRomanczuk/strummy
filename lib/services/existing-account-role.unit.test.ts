/** @jest-environment node */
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
const findEq = jest.fn((_column: string, _value: string) => ({ maybeSingle }));
const updateEq = jest.fn();
const update = jest.fn((_row: unknown) => ({ eq: updateEq }));
const admin = {
  from: () => ({ select: () => ({ eq: findEq }), update }),
} as never;

const invite = (role: 'student' | 'teacher' | 'admin', fullName = 'Typed Name', phone = '222') =>
  addRoleToExistingAccount(
    admin,
    { email: ' Boss@Studio.PL', fullName, phone, role },
    'actor-auth'
  );
const setProfile = (profile: Record<string, unknown> | null) =>
  maybeSingle.mockResolvedValue({ data: profile, error: null });

beforeEach(() => {
  jest.clearAllMocks();
  updateEq.mockResolvedValue({ error: null });
  mockFindAccount.mockResolvedValue({ account: { email: 'boss@studio.pl' }, error: null });
  setProfile({ id: 'p1', user_id: 'auth-1', full_name: 'Real Name', phone: '111' });
});

describe('addRoleToExistingAccount', () => {
  it.each([
    ['student', { is_student: true }],
    ['teacher', { is_teacher: true }],
    ['admin', { is_admin: true }],
  ] as const)('%s: writes that one flag and keeps the name and phone', async (role, expected) => {
    await expect(invite(role)).resolves.toBe('auth-1');
    expect(update.mock.calls).toEqual([[expected]]);
    expect(updateEq).toHaveBeenCalledWith('id', 'p1');
  });

  it('looks the address up normalised', async () => {
    await invite('teacher');
    expect(findEq).toHaveBeenCalledWith('email', 'boss@studio.pl');
  });

  it('fills in a name and phone the person does not have', async () => {
    setProfile({ id: 'p1', user_id: 'auth-1', full_name: ' ', phone: null });
    await invite('teacher');
    expect(update).toHaveBeenCalledWith({
      is_teacher: true,
      full_name: 'Typed Name',
      phone: '222',
    });
  });

  it('does not write empty values over empty fields', async () => {
    setProfile({ id: 'p1', user_id: 'auth-1', full_name: null, phone: null });
    await invite('teacher', '', '');
    expect(update).toHaveBeenCalledWith({ is_teacher: true });
  });

  it.each([
    ['no profile', null],
    ['a profile without an account', { id: 'p1', user_id: null, full_name: null, phone: null }],
  ])('returns null and writes nothing for %s', async (_case, profile) => {
    setProfile(profile);
    await expect(invite('teacher')).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('throws a fixed text when the lookup fails', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    await expect(invite('teacher')).rejects.toThrow(
      /^Failed to invite user: the address could not be checked$/
    );
    expect(update).not.toHaveBeenCalled();
  });

  it.each([['new@studio.pl'], [undefined]])(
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
