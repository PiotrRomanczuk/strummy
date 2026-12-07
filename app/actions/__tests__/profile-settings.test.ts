import { updateProfileNameAction, updateLocaleAction } from '../profile-settings';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

const mockCookieSet = jest.fn();
jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve({ set: mockCookieSet })),
}));

const mockSelect = jest.fn();
const mockEq = jest.fn(() => ({ select: mockSelect }));
const mockUpdate = jest.fn(() => ({ eq: mockEq }));
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({ from: () => ({ update: mockUpdate }) })),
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
  mockSelect.mockResolvedValue({ data: [{ id: 'profile-123' }], error: null });
});

describe('updateProfileNameAction', () => {
  it('refuses when there is no session', async () => {
    signedOut();
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'Not signed in.' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('refuses a demo account', async () => {
    signedIn(true);
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ error: 'This action is not available on test accounts' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('saves the profile of the signed-in owner', async () => {
    signedIn();
    const result = await updateProfileNameAction({}, form('Ada Lovelace'));
    expect(result).toEqual({ saved: true });
    expect(mockUpdate).toHaveBeenCalledWith({ full_name: 'Ada Lovelace' });
    expect(mockEq).toHaveBeenCalledWith('user_id', 'user-123');
  });
});

describe('updateLocaleAction', () => {
  it('sets only the cookie for a logged-out visitor', async () => {
    signedOut();
    const result = await updateLocaleAction('pl');
    expect(result).toEqual({});
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCookieSet).toHaveBeenCalled();
  });

  it('persists the locale for the signed-in owner', async () => {
    signedIn();
    const result = await updateLocaleAction('pl');
    expect(result).toEqual({});
    expect(mockUpdate).toHaveBeenCalledWith({ locale: 'pl' });
    expect(mockEq).toHaveBeenCalledWith('user_id', 'user-123');
  });
});
