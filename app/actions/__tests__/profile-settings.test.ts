/**
 * The paths of the profile actions that never reach the database: refusals,
 * validation and the language cookie. The writes themselves are checked on the
 * real database in profile-settings.rls.test.ts — no Supabase client is faked
 * here.
 */
import { updateProfileNameAction, updateLocaleAction } from '../profile-settings';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

const mockCookieSet = jest.fn();
jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve({ set: mockCookieSet })),
}));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;
type Roles = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

const signedIn = (isDevelopment = false) =>
  mockRoles.mockResolvedValue({
    user: { id: 'user-123' },
    profileId: 'profile-123',
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    isParent: false,
    isDevelopment,
  } as unknown as Roles);

const signedOut = () =>
  mockRoles.mockResolvedValue({ user: null, profileId: '' } as unknown as Roles);

const form = (fullName: string) => {
  const data = new FormData();
  data.set('full_name', fullName);
  return data;
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('updateProfileNameAction', () => {
  it('refuses when there is no session', async () => {
    signedOut();
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'Not signed in.' });
  });

  it('refuses a demo account', async () => {
    signedIn(true);
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'This action is not available on test accounts' });
  });

  it('rejects an empty name before looking at the session', async () => {
    signedOut();
    const result = await updateProfileNameAction({}, form('   '));
    expect(result).toEqual({ error: 'Name is required' });
    expect(mockRoles).not.toHaveBeenCalled();
  });
});

describe('updateLocaleAction', () => {
  it('sets only the cookie for a logged-out visitor', async () => {
    signedOut();
    const result = await updateLocaleAction('pl');
    expect(result).toEqual({});
    expect(mockCookieSet).toHaveBeenCalledWith('NEXT_LOCALE', 'pl', expect.any(Object));
  });

  it('refuses an unknown language without touching the cookie', async () => {
    signedOut();
    const result = await updateLocaleAction('xx' as never);
    expect(result).toEqual({ error: 'Invalid language.' });
    expect(mockCookieSet).not.toHaveBeenCalled();
  });
});
