/** @jest-environment node */
import { createExpectedProfile, removeExpectedProfile } from './expected-profile';

const findProfileByEmail = jest.fn();
jest.mock('@/lib/services/profile-email-lookup', () => ({
  findProfileByEmail: (...args: unknown[]) => findProfileByEmail(...args),
}));

const single = jest.fn();
const insert = jest.fn((_row: unknown) => ({ select: () => ({ single }) }));
const is = jest.fn((_column: string, _value: null) => Promise.resolve({ error: null }));
const eq = jest.fn((_column: string, _value: string) => ({ is }));
const admin = { from: () => ({ insert, delete: () => ({ eq }) }) } as never;
const teacher = { email: 'new@studio.pl', fullName: 'New Teacher', role: 'teacher' } as const;

beforeEach(() => jest.clearAllMocks());

describe('createExpectedProfile', () => {
  it('creates an unclaimed profile with the invited role', async () => {
    findProfileByEmail.mockResolvedValue(null);
    single.mockResolvedValue({ data: { id: 'p1' }, error: null });
    await expect(createExpectedProfile(admin, teacher)).resolves.toBe('p1');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        invite_email: 'new@studio.pl',
        is_shadow: true,
        is_teacher: true,
        is_student: false,
        is_admin: false,
      })
    );
  });

  it('adds nothing when a profile already holds the address', async () => {
    findProfileByEmail.mockResolvedValue({ id: 'existing' });
    await expect(createExpectedProfile(admin, teacher)).resolves.toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });

  it('stops the invite when the profile cannot be created', async () => {
    findProfileByEmail.mockResolvedValue(null);
    single.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    await expect(createExpectedProfile(admin, teacher)).rejects.toThrow(
      'Failed to invite user: the profile could not be created'
    );
  });
});

describe('removeExpectedProfile', () => {
  it('deletes only a profile nobody claimed', async () => {
    await removeExpectedProfile(admin, 'p1');
    expect(eq).toHaveBeenCalledWith('id', 'p1');
    expect(is).toHaveBeenCalledWith('user_id', null);
  });

  it('does nothing when no profile was created', async () => {
    await removeExpectedProfile(admin, null);
    expect(eq).not.toHaveBeenCalled();
  });
});
