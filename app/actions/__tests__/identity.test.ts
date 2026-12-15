import { listIdentities, unlinkIdentity } from '../identity';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const mockUnlinkIdentity = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({ auth: { unlinkIdentity: mockUnlinkIdentity } })),
}));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;
type Roles = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
type Identity = {
  id: string;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
};

const signedIn = (identities: Identity[], isDevelopment = false) =>
  mockRoles.mockResolvedValue({
    user: { id: 'user-123', identities },
    profileId: 'profile-123',
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    isParent: false,
    isDevelopment,
  } as unknown as Roles);

const signedOut = () =>
  mockRoles.mockResolvedValue({ user: null, profileId: '' } as unknown as Roles);

const email: Identity = {
  id: 'id-1',
  provider: 'email',
  created_at: '2025-01-01',
  last_sign_in_at: '2025-01-15',
};
const google: Identity = {
  id: 'id-2',
  provider: 'google',
  created_at: '2025-01-05',
  last_sign_in_at: null,
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('listIdentities', () => {
  it('refuses when there is no session', async () => {
    signedOut();
    const result = await listIdentities();
    expect(result).toEqual({ error: 'Unauthorized' });
  });

  it('returns the owner identities', async () => {
    signedIn([email, google]);
    const result = await listIdentities();
    expect(result).toMatchObject({ success: true });
    expect('identities' in result && result.identities).toHaveLength(2);
    expect('identities' in result && result.identities[0].provider).toBe('email');
    expect('identities' in result && result.identities[1].provider).toBe('google');
  });

  it('handles a user with no identities', async () => {
    signedIn([]);
    const result = await listIdentities();
    expect(result).toEqual({ success: true, identities: [] });
  });
});

describe('unlinkIdentity', () => {
  it('refuses when there is no session', async () => {
    signedOut();
    const result = await unlinkIdentity('id-1');
    expect(result).toEqual({ error: 'Unauthorized' });
    expect(mockUnlinkIdentity).not.toHaveBeenCalled();
  });

  it('refuses a demo account', async () => {
    signedIn([email, google], true);
    const result = await unlinkIdentity('id-2');
    expect(result).toEqual({ error: 'This action is not available on test accounts' });
    expect(mockUnlinkIdentity).not.toHaveBeenCalled();
  });

  it('prevents unlinking the only identity', async () => {
    signedIn([email]);
    const result = await unlinkIdentity('id-1');
    expect(result).toEqual({
      error: 'Cannot remove your only sign-in method. Add another method first.',
    });
    expect(mockUnlinkIdentity).not.toHaveBeenCalled();
  });

  it('returns an error for a non-existent identity', async () => {
    signedIn([email, google]);
    const result = await unlinkIdentity('id-nonexistent');
    expect(result).toEqual({ error: 'Identity not found.' });
  });

  it('unlinks the identity for its owner', async () => {
    signedIn([email, google]);
    mockUnlinkIdentity.mockResolvedValue({ error: null });
    const result = await unlinkIdentity('id-2');
    expect(result).toEqual({ success: true });
    expect(mockUnlinkIdentity).toHaveBeenCalledWith(google);
  });

  it('returns an error on unlink failure', async () => {
    signedIn([email, google]);
    mockUnlinkIdentity.mockResolvedValue({ error: { message: 'Unlink failed' } });
    const result = await unlinkIdentity('id-2');
    expect(result).toEqual({ error: 'Unlink failed' });
  });
});
