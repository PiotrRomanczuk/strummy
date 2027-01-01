/**
 * The e-mail change, and what the deletion request answers when the database
 * fails. Who may ask for a deletion, for whom, and the stamp it writes:
 * `app/actions/account.rls.test.ts`.
 */
import { requestEmailChange, requestAccountDeletion, cancelAccountDeletion } from '../account';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;
type Roles = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
const session = (isDevelopment = false) =>
  ({
    user: { id: 'user-123' },
    profileId: 'profile-123',
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    isParent: false,
    isDevelopment,
  }) as unknown as Roles;
const noSession = () => ({ user: null, profileId: '' }) as unknown as Roles;
const DEMO_ERROR = 'This action is not available on test accounts';

// Mock Supabase clients
const mockUpdateUser = jest.fn();
const mockEq = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    auth: { updateUser: mockUpdateUser },
  })),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({ from: () => ({ update: () => ({ eq: mockEq }) }) })),
}));

beforeEach(() => {
  jest.clearAllMocks();

  mockRoles.mockResolvedValue(session());
});

describe('requestEmailChange', () => {
  it('should return error when not authenticated', async () => {
    mockRoles.mockResolvedValue(noSession());
    const result = await requestEmailChange('new@example.com');
    expect(result).toEqual({ error: 'Unauthorized' });
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('refuses a demo account', async () => {
    mockRoles.mockResolvedValue(session(true));
    const result = await requestEmailChange('new@example.com');
    expect(result).toEqual({ error: DEMO_ERROR });
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('should request email change successfully', async () => {
    mockUpdateUser.mockResolvedValue({ error: null });
    const result = await requestEmailChange('new@example.com');
    expect(result).toEqual({
      success: true,
      message: expect.stringContaining('confirmation email'),
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({ email: 'new@example.com' });
  });

  it('should handle already registered email', async () => {
    mockUpdateUser.mockResolvedValue({ error: { message: 'Email already registered' } });
    const result = await requestEmailChange('taken@example.com');
    expect(result.error).toContain('already in use');
  });

  it('should pass through other errors', async () => {
    mockUpdateUser.mockResolvedValue({ error: { message: 'Some other error' } });
    const result = await requestEmailChange('new@example.com');
    expect(result.error).toBe('Some other error');
  });
});

describe('requestAccountDeletion', () => {
  it('should return error on database failure', async () => {
    mockEq.mockResolvedValue({ error: { message: 'DB error' } });
    const result = await requestAccountDeletion();
    expect(result.error).toBe('Failed to schedule account deletion.');
  });
});

describe('cancelAccountDeletion', () => {
  it('should return error on database failure', async () => {
    mockEq.mockResolvedValue({ error: { message: 'DB error' } });
    const result = await cancelAccountDeletion();
    expect(result.error).toBe('Failed to cancel account deletion.');
  });
});
